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
    private var pendingProfile: Profile?; private var restoreFrames = 0; private var restoreStart: TimeInterval = 0; private var restoreVerified = false
    private var profilesBusy = false
    private var depthEnabled = false
    private var depthSupported: Bool { ARWorldTrackingConfiguration.supportsFrameSemantics(.sceneDepth) }
    private struct Geometry: Codable {
        let version: Int; let width: Double; let depth: Double; let scale: Double
        var valid: Bool { version == 1 && width.isFinite && depth.isFinite && scale.isFinite && width >= 0.28 && width <= 3.1 && depth >= 0.25 && depth <= 3.1 && width/depth >= 0.55 && width/depth <= 3 && width*depth <= 6 && abs(scale-sqrt(width*depth/1.5)) < 0.001 }
        var packet: [String:Any] { ["version":version,"width":width,"depth":depth,"scale":scale] }
    }
    private struct Profile: Codable { let id: UUID; var name: String; let anchor: UUID; let geometry: Geometry; let map: Data }
    private let maxMapBytes = 20*1024*1024
    private let maxProfiles = 8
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
          anchor:(t,p)=>window.webkit.messageHandlers.kale.postMessage({action:'anchor',token:t,pose:p}),
          saveProfile:(t,p)=>window.webkit.messageHandlers.kale.postMessage({action:'saveProfile',token:t,geometry:p}),
          manageProfiles:t=>window.webkit.messageHandlers.kale.postMessage({action:'manageProfiles',token:t}),
          setDepth:(t,on)=>window.webkit.messageHandlers.kale.postMessage({action:'setDepth',token:t,enabled:on})};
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
            token = id; seq = 0; lastSent = 0; lastPlaneSent = 0; anchorID = nil; pendingProfile = nil; restoreFrames = 0; depthEnabled = false
            guard ARWorldTrackingConfiguration.isSupported else { fail("Bu cihaz ARKit dünya takibini desteklemiyor."); return }
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                DispatchQueue.main.async {
                    guard let self = self, self.token == id else { return }
                    guard granted else { self.fail("Kamera izni verilmedi."); return }
                    let c = ARWorldTrackingConfiguration()
                    c.planeDetection = [.horizontal]; c.worldAlignment = .gravity
                    if self.depthSupported { c.frameSemantics.insert(.sceneDepth) }
                    self.config = c; self.active = true
                    self.ar.session.run(c, options: [.resetTracking,.removeExistingAnchors])
                }
            }
        case "stop":
            guard id == token else { return }
            active = false; token = -1; anchorID = nil; config = nil; pendingProfile = nil; restoreFrames = 0; ar.session.pause()
        case "setDepth":
            guard id == token, active else { return }; depthEnabled = (p["enabled"] as? Bool == true) && depthSupported
        case "saveProfile":
            guard id == token, active, let raw = p["geometry"] as? String, raw.utf8.count < 300,
                  let data = raw.data(using:.utf8), let geometry = try? JSONDecoder().decode(Geometry.self,from:data), geometry.valid else { return }
            saveProfile(geometry)
        case "manageProfiles":
            guard id == token, active, anchorID == nil, pendingProfile == nil else { return }
            showProfiles()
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
    private func profileDirectory() throws -> URL {
        let root = try FileManager.default.url(for:.applicationSupportDirectory,in:.userDomainMask,appropriateFor:nil,create:true)
        var dir = root.appendingPathComponent("KaleWorldMaps",isDirectory:true)
        try FileManager.default.createDirectory(at:dir,withIntermediateDirectories:true)
        var values = URLResourceValues(); values.isExcludedFromBackup = true; try dir.setResourceValues(values)
        return dir
    }
    private func profileURL(_ id: UUID) throws -> URL { try profileDirectory().appendingPathComponent(id.uuidString+".map") }
    private func readProfile(_ url: URL) -> Profile? {
        guard let size = try? url.resourceValues(forKeys:[.fileSizeKey]).fileSize, size <= maxMapBytes+65536,
              let data = try? Data(contentsOf:url), let p = try? PropertyListDecoder().decode(Profile.self,from:data),
              p.geometry.valid, p.map.count <= maxMapBytes, p.name.count <= 60,
              url.deletingPathExtension().lastPathComponent == p.id.uuidString else { return nil }
        return p
    }
    private func listProfiles() -> [Profile] {
        guard let dir = try? profileDirectory(), let urls = try? FileManager.default.contentsOfDirectory(at:dir,includingPropertiesForKeys:[.fileSizeKey]) else { return [] }
        return urls.filter{$0.pathExtension=="map"}.prefix(maxProfiles).compactMap{readProfile($0)}
    }
    private func writeProfile(_ p: Profile) throws {
        let encoder = PropertyListEncoder(); encoder.outputFormat = .binary
        let data = try encoder.encode(p)
        guard data.count <= maxMapBytes+65536 else { throw CocoaError(.fileWriteOutOfSpace) }
        try data.write(to:profileURL(p.id),options:[.atomic,.completeFileProtection])
    }
    private func notice(_ text: String) {
        guard presentedViewController == nil else { return }
        let a = UIAlertController(title:"Masa hafızası",message:text,preferredStyle:.alert)
        a.addAction(UIAlertAction(title:"Tamam",style:.cancel)); present(a,animated:true)
    }
    private func askName(_ title: String, initial: String = "", completion: @escaping (String)->Void) {
        guard presentedViewController == nil else { return }
        let a = UIAlertController(title:title,message:"Mekânsal harita yalnızca bu cihazda saklanır.",preferredStyle:.alert)
        a.addTextField{$0.text = initial; $0.placeholder = "Masa adı"}
        a.addAction(UIAlertAction(title:"İptal",style:.cancel))
        a.addAction(UIAlertAction(title:"Kaydet",style:.default){_ in
            let name = String((a.textFields?.first?.text ?? "").trimmingCharacters(in:.whitespacesAndNewlines).prefix(60))
            if !name.isEmpty { completion(name) }
        })
        present(a,animated:true)
    }
    private func saveProfile(_ geometry: Geometry) {
        guard !profilesBusy, let id = anchorID, let frame = ar.session.currentFrame,
              case .normal = frame.camera.trackingState, frame.worldMappingStatus == .mapped else {
            notice("Önce masayı daha fazla tara; dünya haritası henüz yeterli değil."); return
        }
        guard listProfiles().count < maxProfiles else { notice("En fazla 8 masa kaydedilebilir. Önce eski bir kaydı sil."); return }
        let epoch = token
        askName("Bu masayı kaydet") { [weak self] name in
            guard let self = self, self.active, self.token == epoch, !self.profilesBusy else { return }
            self.profilesBusy = true
            self.ar.session.getCurrentWorldMap { map,error in
                DispatchQueue.main.async {
                    self.profilesBusy = false
                    guard self.active, self.token == epoch else { return }
                    do {
                        guard error == nil, let map = map, map.anchors.contains(where:{$0.identifier == id}) else { throw CocoaError(.fileWriteUnknown) }
                        let bytes = try NSKeyedArchiver.archivedData(withRootObject:map,requiringSecureCoding:true)
                        guard bytes.count <= self.maxMapBytes else { throw CocoaError(.fileWriteOutOfSpace) }
                        try self.writeProfile(Profile(id:UUID(),name:name,anchor:id,geometry:geometry,map:bytes))
                        self.notice("Masa kaydedildi.")
                    } catch { self.notice("Harita kaydedilemedi. Yüzeyi yeniden tara.") }
                }
            }
        }
    }
    private func showProfiles() {
        guard presentedViewController == nil else { return }
        let profiles = listProfiles(), a = UIAlertController(title:"Kayıtlı masalar",message:profiles.isEmpty ? "Henüz kayıt yok. Oyunu duraklatıp masayı kaydedebilirsin." : "Bir profil seç.",preferredStyle:.alert)
        for p in profiles { a.addAction(UIAlertAction(title:p.name,style:.default){[weak self] _ in self?.profileActions(p)}) }
        a.addAction(UIAlertAction(title:"Kapat",style:.cancel)); present(a,animated:true)
    }
    private func profileActions(_ p: Profile) {
        let a = UIAlertController(title:p.name,message:"Kayıtlı ortamı yeniden tanı veya profili yönet.",preferredStyle:.alert)
        a.addAction(UIAlertAction(title:"Bu masayı yükle",style:.default){[weak self] _ in self?.loadProfile(p)})
        a.addAction(UIAlertAction(title:"Yeniden adlandır",style:.default){[weak self] _ in self?.askName("Masa adı",initial:p.name){name in
            guard let self = self else { return }; var renamed=p; renamed.name=name
            do { try self.writeProfile(renamed); self.notice("Masa adı güncellendi.") } catch { self.notice("Kayıt güncellenemedi.") }
        }})
        a.addAction(UIAlertAction(title:"Sil",style:.destructive){[weak self] _ in
            guard let self = self else { return }; let confirm = UIAlertController(title:"Bu masa kaydı silinsin mi?",message:p.name,preferredStyle:.alert)
            confirm.addAction(UIAlertAction(title:"İptal",style:.cancel))
            confirm.addAction(UIAlertAction(title:"Sil",style:.destructive){_ in do { try FileManager.default.removeItem(at:self.profileURL(p.id)); self.notice("Kayıt silindi.") } catch { self.notice("Kayıt silinemedi.") }})
            self.present(confirm,animated:true)
        })
        a.addAction(UIAlertAction(title:"İptal",style:.cancel)); present(a,animated:true)
    }
    private func loadProfile(_ p: Profile) {
        guard active, anchorID == nil, p.geometry.valid, p.map.count <= maxMapBytes else { return }
        do {
            guard let map = try NSKeyedUnarchiver.unarchivedObject(ofClass:ARWorldMap.self,from:p.map),
                  map.anchors.contains(where:{$0.identifier == p.anchor && $0.name=="kale-arena"}) else { throw CocoaError(.fileReadCorruptFile) }
            let c = ARWorldTrackingConfiguration(); c.planeDetection = [.horizontal]; c.worldAlignment = .gravity; c.initialWorldMap = map
            if depthSupported { c.frameSemantics.insert(.sceneDepth) }
            pendingProfile=p; restoreFrames=0; restoreVerified=false; restoreStart=ProcessInfo.processInfo.systemUptime; anchorID=p.anchor; config=c
            ar.session.run(c,options:[.resetTracking,.removeExistingAnchors])
        } catch { notice("Kayıt bozuk veya uyumsuz. Yeni bir masa tara.") }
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
    private func sampleDepth(_ frame: ARFrame, orientation: UIInterfaceOrientation) -> [String:Any]? {
        guard depthEnabled, let data = frame.sceneDepth, let confidence = data.confidenceMap else { return nil }
        let depth = data.depthMap
        guard CVPixelBufferGetPixelFormatType(depth) == kCVPixelFormatType_DepthFloat32,
              CVPixelBufferGetPixelFormatType(confidence) == kCVPixelFormatType_OneComponent8,
              CVPixelBufferLockBaseAddress(depth,.readOnly) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(depth,.readOnly) }
        guard CVPixelBufferLockBaseAddress(confidence,.readOnly) == kCVReturnSuccess else { return nil }
        defer { CVPixelBufferUnlockBaseAddress(confidence,.readOnly) }
        let dw=CVPixelBufferGetWidth(depth), dh=CVPixelBufferGetHeight(depth)
        guard dw == CVPixelBufferGetWidth(confidence),dh == CVPixelBufferGetHeight(confidence),
              let db=CVPixelBufferGetBaseAddress(depth),let cb=CVPixelBufferGetBaseAddress(confidence) else { return nil }
        let ds=CVPixelBufferGetBytesPerRow(depth),cs=CVPixelBufferGetBytesPerRow(confidence)
        let inverse=frame.displayTransform(for:orientation,viewportSize:ar.bounds.size).inverted()
        let w=32,h=24;var mm=[Int]();mm.reserveCapacity(w*h)
        for y in 0..<h { for x in 0..<w {
            let p=CGPoint(x:(CGFloat(x)+0.5)/CGFloat(w),y:(CGFloat(y)+0.5)/CGFloat(h)).applying(inverse)
            var value=0
            if p.x>=0,p.x<1,p.y>=0,p.y<1 {
                let ix=Int(p.x*CGFloat(dw)),iy=Int(p.y*CGFloat(dh))
                let conf=cb.load(fromByteOffset:iy*cs+ix,as:UInt8.self)
                let z=db.load(fromByteOffset:iy*ds+ix*4,as:Float.self)
                if conf>=1,z.isFinite,z>=0.1,z<=12 { value=Int((z*1000).rounded()) }
            }
            mm.append(value)
        }}
        return ["width":w,"height":h,"timestamp":frame.timestamp*1000,"mm":mm]
    }
    func session(_ session: ARSession, didUpdate frame: ARFrame) {
        guard active, UIApplication.shared.applicationState == .active, !delivering, frame.timestamp-lastSent >= 0.033 else { return }
        lastSent = frame.timestamp; seq += 1
        var p: [String:Any] = ["token":token,"seq":seq,"tracking":false,"version":1,"timestamp":frame.timestamp*1000,"viewport":[ar.bounds.width,ar.bounds.height],"depthSupported":depthSupported]
        if case .normal = frame.camera.trackingState, let orientation = view.window?.windowScene?.interfaceOrientation, orientation != .unknown, ar.bounds.width > 0, ar.bounds.height > 0 {
            p["tracking"] = true
            p["view"] = array(frame.camera.viewMatrix(for: orientation))
            p["projection"] = array(webProjection(frame.camera.projectionMatrix(for: orientation, viewportSize: ar.bounds.size, zNear: 0.01, zFar: 30), near: 0.01))
            if let depth=sampleDepth(frame,orientation:orientation) { p["depth"]=depth }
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
        if let profile = pendingProfile {
            if !restoreVerified && ProcessInfo.processInfo.systemUptime-restoreStart > 45 { pendingProfile=nil; fail("Kayıtlı ortam doğrulanamadı. Menüye dönüp yeniden dene."); return }
            if p["tracking"] as? Bool == true, p["anchor"] != nil, frame.worldMappingStatus == .mapped {
                restoreFrames += 1
            } else { restoreFrames = 0 }
            if restoreFrames >= 5 || restoreVerified {
                restoreVerified=true
                p["mapState"]="restored"; p["profile"]=profile.geometry.packet
                // Keep sending restored metadata until this session ends; JS
                // accepts it only once after observing the relocalizing state.
            } else {
                p["mapState"]="relocalizing"; p["tracking"]=false; p.removeValue(forKey:"anchor"); p.removeValue(forKey:"hit")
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
