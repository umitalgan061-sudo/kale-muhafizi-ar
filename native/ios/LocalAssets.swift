import Foundation
import Network

// Read-only, loopback-bound static asset server. No remote service, writes,
// camera uploads, directory listings or arbitrary filesystem paths.
final class LocalAssets {
    private let listener: NWListener
    private let root: URL
    private let queue = DispatchQueue(label: "kale.local-assets", qos: .userInitiated)
    init() throws {
        guard let url = Bundle.main.url(forResource: "Web", withExtension: nil) else { throw CocoaError(.fileNoSuchFile) }
        root = url.standardizedFileURL
        let p = NWParameters.tcp
        p.requiredLocalEndpoint = .hostPort(host: .ipv4(IPv4Address("127.0.0.1")!), port: .any)
        listener = try NWListener(using: p)
    }
    func start(ready: @escaping (URL)->Void) {
        listener.stateUpdateHandler = { [weak self] state in
            guard case .ready = state, let port = self?.listener.port,
                  let url = URL(string: "http://127.0.0.1:\(port.rawValue)/") else { return }
            DispatchQueue.main.async { ready(url) }
        }
        listener.newConnectionHandler = { [weak self] conn in
            guard let self = self else { conn.cancel(); return }
            conn.start(queue: self.queue); self.read(conn, Data())
        }
        listener.start(queue: queue)
    }
    private func read(_ c: NWConnection, _ previous: Data) {
        c.receive(minimumIncompleteLength: 1, maximumLength: 8192) { [weak self] data,_,complete,error in
            guard let self = self else { c.cancel(); return }
            var bytes = previous; if let d = data { bytes.append(d) }
            if bytes.count > 16384 { self.respond(c, status: "400 Bad Request", type: "text/plain", body: Data()); return }
            if bytes.range(of: Data("\r\n\r\n".utf8)) != nil {
                self.serve(c, String(data: bytes,encoding: .utf8) ?? "")
            } else if complete || error != nil { c.cancel() } else { self.read(c,bytes) }
        }
    }
    private func serve(_ c: NWConnection,_ request: String) {
        let line = request.components(separatedBy: "\r\n").first ?? ""
        let parts = line.split(separator: " ")
        guard parts.count == 3, parts[0] == "GET",
              let target = String(parts[1]).components(separatedBy: "?").first?.removingPercentEncoding,
              target.hasPrefix("/"), !target.contains(".."), !target.contains("\\"), !target.contains("\0") else {
            respond(c,status:"400 Bad Request",type:"text/plain",body:Data()); return
        }
        let path = target == "/" ? "index.html" : String(target.dropFirst())
        let file = root.appendingPathComponent(path).standardizedFileURL
        guard file.path.hasPrefix(root.path+"/"), let data = try? Data(contentsOf: file, options:.mappedIfSafe) else {
            respond(c,status:"404 Not Found",type:"text/plain",body:Data()); return
        }
        let mime = ["html":"text/html; charset=utf-8","js":"application/javascript","mjs":"application/javascript","css":"text/css","json":"application/json","wasm":"application/wasm","png":"image/png","webp":"image/webp","jpg":"image/jpeg","svg":"image/svg+xml","glb":"model/gltf-binary","mp3":"audio/mpeg","wav":"audio/wav","ogg":"audio/ogg","txt":"text/plain"]
        respond(c,status:"200 OK",type:mime[file.pathExtension.lowercased()] ?? "application/octet-stream",body:data)
    }
    private func respond(_ c: NWConnection,status:String,type:String,body:Data) {
        let header = "HTTP/1.1 \(status)\r\nContent-Type: \(type)\r\nContent-Length: \(body.count)\r\nConnection: close\r\nContent-Security-Policy: default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; worker-src 'self' blob:; frame-src 'none'; object-src 'none'\r\nX-Content-Type-Options: nosniff\r\n\r\n"
        var response = Data(header.utf8); response.append(body)
        c.send(content: response, completion: .contentProcessed { _ in c.cancel() })
    }
    deinit { listener.cancel() }
}
