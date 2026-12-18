import UIKit
import ARKit
import RealityKit
import WebKit
import AVFoundation
import simd

@main final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let w = UIWindow(frame: UIScreen.main.bounds)
        w.rootViewController = GameController()
        w.makeKeyAndVisible()
        window = w
        return true
    }
}

final class GameController: UIViewController, ARSessionDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    private let ar = ARView(frame: .zero, cameraMode: .ar, automaticallyConfigureSession: false)
    private var web: WKWebView!
    private var server: LocalAssets?
    private var origin: URL?
    private var token = -1, seq = 0
    private var active = false, delivering = false
    private var lastSent: TimeInterval = 0
    private var lastPlaneSent: TimeInterval = 0
    private var anchorID: UUID?
    private var config: ARWorldTrackingConfiguration?
    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        ar.frame = view.bounds; ar.autoresizingMask = [.flexibleWidth,.flexibleHeight]
        ar.session.delegate = self; ar.session.delegateQueue = .main
        view.addSubview(ar)
        let c = WKWebViewConfiguration()
        c.allowsInlineMediaPlayback = true
        c.userContentController.add(self, name: "kale")
        c.userContentController.addUserScript(WKUserScript(source: """
        window.KaleNative={platform:'arkit',
          start:t=>window.webkit.messageHandlers.kale.postMessage({action:'start',token:t}),
          stop:t=>window.webkit.messageHandlers.kale.postMessage({action:'stop',token:t}),
          anchor:(t,p)=>window.webkit.messageHandlers.kale.postMessage({action:'anchor',token:t,pose:p})};
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: view.bounds, configuration: c)
        web.autoresizingMask = [.flexibleWidth,.flexibleHeight]
        web.isOpaque = false; web.backgroundColor = .clear; web.scrollView.backgroundColor = .clear
        web.scrollView.isScrollEnabled = false; web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = self
        view.addSubview(web)
        NotificationCenter.default.addObserver(self, selector: #selector(suspend), name: UIApplication.willResignActiveNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(resume), name: UIApplication.didBecomeActiveNotification, object: nil)
        do {
            let assets = try LocalAssets()
            server = assets
            assets.start { [weak self] url in
                guard let self = self else { return }
                self.origin = url
                self.web.load(URLRequest(url: url.appendingPathComponent("index.html")))
            }
        } catch { web.loadHTMLString("<p>Yerel oyun dosyaları açılamadı.</p>", baseURL: nil) }
    }
    private func allowed(_ url: URL?) -> Bool {
        guard let u = url, let o = origin else { return false }
        return u.scheme == o.scheme && u.host == o.host && u.port == o.port
    }
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(allowed(navigationAction.request.url) ? .allow : .cancel)
    }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, allowed(message.frameInfo.request.url),
              let p = message.body as? [String:Any], let id = p["token"] as? Int, let action = p["action"] as? String else { return }
        switch action {
        case "start":
            guard !active else { return }
            token = id; seq = 0; lastSent = 0; lastPlaneSent = 0; anchorID = nil
            guard ARWorldTrackingConfiguration.isSupported else { fail("Bu cihaz ARKit dünya takibini desteklemiyor."); return }
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                DispatchQueue.main.async {
                    guard let self = self, self.token == id else { return }
                    guard granted else { self.fail("Kamera izni verilmedi."); return }
                    let c = ARWorldTrackingConfiguration()
                    c.planeDetection = [.horizontal]; c.worldAlignment = .gravity
                    self.config = c; self.active = true
                    self.ar.session.run(c, options: [.resetTracking,.removeExistingAnchors])
                }
            }
        case "stop":
            guard id == token else { return }
            active = false; token = -1; anchorID = nil; config = nil; ar.session.pause()
        case "anchor":
            guard active, id == token, let str = p["pose"] as? String, str.utf8.count < 300,
                  let data = str.data(using: .utf8), let values = try? JSONDecoder().decode([Float].self, from: data),
                  values.count == 7, values.allSatisfy({$0.isFinite}) else { return }
            let q = simd_quatf(ix: values[3], iy: values[4], iz: values[5], r: values[6])
            guard abs(simd_length(q.vector)-1) < 0.01 else { fail("Anchor dönüşümü geçersiz."); return }
            var matrix = simd_float4x4(q)
            matrix.columns.3 = SIMD4<Float>(values[0],values[1],values[2],1)
            if let old = anchorID, let a = ar.session.currentFrame?.anchors.first(where: {$0.identifier == old}) { ar.session.remove(anchor: a) }
            let a = ARAnchor(name: "kale-arena", transform: matrix); anchorID = a.identifier; ar.session.add(anchor: a)
        default: break
        }
    }
    @objc private func suspend() { if active { ar.session.pause() } }
    @objc private func resume() { if active, let c = config { ar.session.run(c) } }
    func sessionShouldAttemptRelocalization(_ session: ARSession) -> Bool { return true }
    func session(_ session: ARSession, didFailWithError error: Error) { fail("ARKit takip hatası: " + error.localizedDescription) }
    private func fail(_ message: String) {
        send(["token": token,"error": message], force: true)
        active = false; ar.session.pause()
    }
    private func array(_ m: simd_float4x4) -> [Float] {
        return [m.columns.0.x,m.columns.0.y,m.columns.0.z,m.columns.0.w,m.columns.1.x,m.columns.1.y,m.columns.1.z,m.columns.1.w,m.columns.2.x,m.columns.2.y,m.columns.2.z,m.columns.2.w,m.columns.3.x,m.columns.3.y,m.columns.3.z,m.columns.3.w]
    }
    // Some native projections use Metal depth [0,1]. Detect the near-plane
    // mapping and convert to WebGL [-1,1] only when necessary.
    private func webProjection(_ p: simd_float4x4, near: Float) -> simd_float4x4 {
        let clip = p * SIMD4<Float>(0,0,-near,1)
        guard abs(clip.w) > 1e-7, abs(clip.z/clip.w) < 0.05 else { return p }
        var r = p
        for i in 0..<4 { r[i][2] = 2*p[i][2]-p[i][3] }
        return r
    }
    func session(_ session: ARSession, didUpdate frame: ARFrame) {
        guard active, UIApplication.shared.applicationState == .active, !delivering, frame.timestamp-lastSent >= 0.033 else { return }
        lastSent = frame.timestamp; seq += 1
        var p: [String:Any] = ["token":token,"seq":seq,"tracking":false,"version":1,"timestamp":frame.timestamp*1000,"viewport":[ar.bounds.width,ar.bounds.height]]
        if case .normal = frame.camera.trackingState, let orientation = view.window?.windowScene?.interfaceOrientation, orientation != .unknown, ar.bounds.width > 0, ar.bounds.height > 0 {
            p["tracking"] = true
            p["view"] = array(frame.camera.viewMatrix(for: orientation))
            p["projection"] = array(webProjection(frame.camera.projectionMatrix(for: orientation, viewportSize: ar.bounds.size, zNear: 0.01, zFar: 30), near: 0.01))
            if frame.timestamp-lastPlaneSent >= 0.3 {
                let planes = frame.anchors.compactMap { $0 as? ARPlaneAnchor }.filter {$0.alignment == .horizontal}.prefix(16)
                p["planes"] = planes.compactMap { plane -> [String:Any]? in
                    let vertices = plane.geometry.boundaryVertices
                    guard vertices.count >= 3, vertices.count <= 128, plane.transform.columns.1.y > 0.97 else { return nil }
                    return ["id":plane.identifier.uuidString,"pose":array(plane.transform),"poly":vertices.map{[$0.x,$0.z]}]
                }
                lastPlaneSent = frame.timestamp
            }
            if let id = anchorID {
                if let a = frame.anchors.first(where: {$0.identifier == id}) { p["anchor"] = array(a.transform) }
            } else if let hit = ar.raycast(from: CGPoint(x: ar.bounds.midX,y: ar.bounds.midY), allowing: .existingPlaneGeometry, alignment: .horizontal).first {
                let t = hit.worldTransform.columns.3; p["hit"] = [t.x,t.y,t.z]
            }
        }
        send(p)
    }
    private func send(_ p: [String:Any], force: Bool = false) {
        guard force || !delivering, let data = try? JSONSerialization.data(withJSONObject: p), let json = String(data: data, encoding: .utf8) else { return }
        delivering = true
        web.evaluateJavaScript("window.__kaleNativeFrame?.("+json+")") { [weak self] _,_ in self?.delivering = false }
    }
}
