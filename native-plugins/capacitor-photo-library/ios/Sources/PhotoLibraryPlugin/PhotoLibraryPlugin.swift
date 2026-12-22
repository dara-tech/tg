import Foundation
import Capacitor
import Photos
import UIKit
import ImageIO

@objc(PhotoLibraryPlugin)
public class PhotoLibraryPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PhotoLibraryPlugin"
    public let jsName = "PhotoLibrary"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listMedia", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getThumbnails", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getMediaFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readMediaFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise)
    ]

    @objc func saveImage(_ call: CAPPluginCall) {
        guard let base64 = call.getString("base64"),
              let data = Data(base64Encoded: base64, options: [.ignoreUnknownCharacters]),
              !data.isEmpty else {
            call.reject("Image data is missing", "missing_data")
            return
        }
        let fileName = sanitizeFileName(call.getString("fileName"))

        PHPhotoLibrary.requestAuthorization(for: .addOnly) { [weak self] status in
            guard status == .authorized || status == .limited else {
                call.reject("Photo library permission was denied", "permission_denied")
                return
            }
            self?.writeToLibrary(data: data, fileName: fileName, call: call)
        }
    }

    @objc func saveVideo(_ call: CAPPluginCall) {
        guard let base64 = call.getString("base64"),
              let data = Data(base64Encoded: base64, options: [.ignoreUnknownCharacters]),
              !data.isEmpty else {
            call.reject("Video data is missing", "missing_data")
            return
        }
        let fileName = sanitizeFileName(call.getString("fileName"), fallback: "video.mp4")
        let ext = (fileName as NSString).pathExtension.lowercased()
        guard ["mp4", "mov", "m4v", "qt"].contains(ext) else {
            call.reject("Video format is not supported by Photos", "unsupported_format")
            return
        }

        PHPhotoLibrary.requestAuthorization(for: .addOnly) { [weak self] status in
            guard status == .authorized || status == .limited else {
                call.reject("Photo library permission was denied", "permission_denied")
                return
            }
            self?.writeVideoToLibrary(data: data, fileName: fileName, call: call)
        }
    }

    /// Lists recent photos and videos, newest first, for the in-app attachment grid.
    @objc func listMedia(_ call: CAPPluginCall) {
        let limit = max(1, min(200, call.getInt("limit") ?? 60))
        let offset = max(0, call.getInt("offset") ?? 0)

        PHPhotoLibrary.requestAuthorization(for: .readWrite) { status in
            guard status == .authorized || status == .limited else {
                call.resolve([
                    "status": "denied",
                    "assets": [],
                    "hasMore": false
                ])
                return
            }

            let options = PHFetchOptions()
            options.sortDescriptors = [NSSortDescriptor(key: "creationDate", ascending: false)]
            options.predicate = NSPredicate(
                format: "mediaType == %d OR mediaType == %d",
                PHAssetMediaType.image.rawValue,
                PHAssetMediaType.video.rawValue
            )
            options.fetchLimit = offset + limit + 1

            let result = PHAsset.fetchAssets(with: options)
            let count = result.count
            let start = min(offset, count)
            let upper = min(count, offset + limit)
            var assets: [[String: Any]] = []
            assets.reserveCapacity(max(0, upper - start))
            for index in start..<max(start, upper) {
                let asset = result.object(at: index)
                assets.append([
                    "id": asset.localIdentifier,
                    "type": asset.mediaType == .video ? "video" : "photo",
                    "width": asset.pixelWidth,
                    "height": asset.pixelHeight,
                    "duration": asset.duration,
                    "createdAt": Int((asset.creationDate?.timeIntervalSince1970 ?? 0) * 1000)
                ])
            }
            call.resolve([
                "status": status == .limited ? "limited" : "authorized",
                "assets": assets,
                "hasMore": count > offset + limit
            ])
        }
    }

    /// Returns small base64 JPEG previews keyed by asset local identifier.
    @objc func getThumbnails(_ call: CAPPluginCall) {
        guard let ids = call.getArray("ids", String.self), !ids.isEmpty else {
            call.resolve(["thumbnails": [:]])
            return
        }
        let side = CGFloat(max(64, min(512, call.getInt("size") ?? 240)))
        let targetSize = CGSize(width: side, height: side)

        let fetched = PHAsset.fetchAssets(withLocalIdentifiers: ids, options: nil)
        var assetsById: [String: PHAsset] = [:]
        fetched.enumerateObjects { asset, _, _ in
            assetsById[asset.localIdentifier] = asset
        }

        DispatchQueue.global(qos: .userInitiated).async {
            let options = PHImageRequestOptions()
            options.resizeMode = .fast
            options.deliveryMode = .highQualityFormat
            options.isNetworkAccessAllowed = true
            options.isSynchronous = true

            let manager = PHImageManager.default()
            var thumbnails: [String: String] = [:]
            for id in ids {
                guard let asset = assetsById[id] else { continue }
                manager.requestImage(
                    for: asset,
                    targetSize: targetSize,
                    contentMode: .aspectFill,
                    options: options
                ) { image, _ in
                    if let image = image, let data = image.jpegData(compressionQuality: 0.72) {
                        thumbnails[id] = "data:image/jpeg;base64," + data.base64EncodedString()
                    }
                }
            }
            DispatchQueue.main.async {
                call.resolve(["thumbnails": thumbnails])
            }
        }
    }

    /// Exports a full-resolution photo (JPEG) or video (original container) to the cache
    /// directory so the web layer can build a File for upload.
    @objc func getMediaFile(_ call: CAPPluginCall) {
        guard let id = call.getString("id") else {
            call.reject("Media identifier is missing", "missing_id")
            return
        }
        let fetched = PHAsset.fetchAssets(withLocalIdentifiers: [id], options: nil)
        guard let asset = fetched.firstObject else {
            call.reject("Photo or video was not found", "not_found")
            return
        }

        let directory = mediaCacheDirectory()
        pruneMediaCache(directory)

        if asset.mediaType == .video {
            guard let resource = PHAssetResource.assetResources(for: asset).first(where: {
                $0.type == .video || $0.type == .fullSizeVideo
            }) else {
                call.reject("Video resource is unavailable", "not_found")
                return
            }
            let originalName = resource.originalFilename
            let ext = (originalName as NSString).pathExtension.lowercased()
            let fileName = ext.isEmpty ? originalName + ".mov" : originalName
            let fileURL = directory.appendingPathComponent("\(UUID().uuidString.prefix(8))-\(fileName)")
            let options = PHAssetResourceRequestOptions()
            options.isNetworkAccessAllowed = true

            PHAssetResourceManager.default().writeData(for: resource, toFile: fileURL, options: options) { error in
                DispatchQueue.main.async {
                    if let error = error {
                        call.reject("Could not export video", "export_failed", error)
                        return
                    }
                    let fileExt = (fileName as NSString).pathExtension.lowercased()
                    let mimeType: String
                    switch fileExt {
                    case "mov", "qt":
                        mimeType = "video/quicktime"
                    case "m4v":
                        mimeType = "video/x-m4v"
                    default:
                        mimeType = "video/mp4"
                    }
                    let size = (try? FileManager.default.attributesOfItem(atPath: fileURL.path)[.size] as? NSNumber)?.intValue ?? 0
                    call.resolve([
                        "uri": fileURL.absoluteString,
                        "fileName": fileName,
                        "mimeType": mimeType,
                        "size": size,
                        "type": "video",
                        "duration": asset.duration,
                        "width": asset.pixelWidth,
                        "height": asset.pixelHeight
                    ])
                }
            }
            return
        }

        let options = PHImageRequestOptions()
        options.isNetworkAccessAllowed = true
        options.version = .current
        options.deliveryMode = .highQualityFormat
        options.isSynchronous = false

        PHImageManager.default().requestImageDataAndOrientation(for: asset, options: options) {
            [weak self] data, dataUTI, _, _ in
            guard let data = data, !data.isEmpty else {
                DispatchQueue.main.async {
                    call.reject("Could not read photo", "export_failed")
                }
                return
            }
            DispatchQueue.global(qos: .userInitiated).async {
                let isPNG = dataUTI == "public.png"
                let isJPEG = dataUTI == "public.jpeg"
                var outputData = data
                var fileExt = isPNG ? "png" : "jpg"
                var mimeType = isPNG ? "image/png" : "image/jpeg"
                if !isPNG && !isJPEG {
                    if let image = UIImage(data: data), let jpeg = image.jpegData(compressionQuality: 0.9) {
                        outputData = jpeg
                        fileExt = "jpg"
                        mimeType = "image/jpeg"
                    }
                }
                let fileName = "IMG_\(Int(Date().timeIntervalSince1970 * 1000)).\(fileExt)"
                let fileURL = directory.appendingPathComponent("\(UUID().uuidString.prefix(8))-\(fileName)")
                do {
                    try outputData.write(to: fileURL, options: .atomic)
                } catch {
                    DispatchQueue.main.async {
                        call.reject("Could not export photo", "export_failed", error)
                    }
                    return
                }
                let width = self?.imagePixelWidth(outputData) ?? asset.pixelWidth
                let height = self?.imagePixelHeight(outputData) ?? asset.pixelHeight
                DispatchQueue.main.async {
                    call.resolve([
                        "uri": fileURL.absoluteString,
                        "fileName": fileName,
                        "mimeType": mimeType,
                        "size": outputData.count,
                        "type": "photo",
                        "width": width,
                        "height": height
                    ])
                }
            }
        }
    }

    /// Reads a previously exported media file in base64 chunks. The web layer cannot fetch
    /// capacitor:// file URLs from the remote server origin, so bytes travel over the bridge.
    @objc func readMediaFile(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri"),
              let url = URL(string: uri),
              url.isFileURL else {
            call.reject("Media file URI is missing", "missing_uri")
            return
        }
        let directory = mediaCacheDirectory().standardizedFileURL.path
        let path = url.standardizedFileURL.path
        guard path.hasPrefix(directory + "/") else {
            call.reject("Media file is outside the attachment cache", "invalid_uri")
            return
        }
        let offset = max(0, call.getInt("offset") ?? 0)
        let length = max(1, min(4 * 1024 * 1024, call.getInt("length") ?? 2 * 1024 * 1024))

        DispatchQueue.global(qos: .userInitiated).async {
            guard let handle = try? FileHandle(forReadingFrom: url) else {
                DispatchQueue.main.async {
                    call.reject("Could not open media file", "read_failed")
                }
                return
            }
            defer { try? handle.close() }
            do {
                let size = (try? FileManager.default.attributesOfItem(atPath: path)[.size] as? NSNumber)?.intValue ?? 0
                let start = min(offset, size)
                try handle.seek(toOffset: UInt64(start))
                let data = try handle.read(upToCount: length) ?? Data()
                let nextOffset = start + data.count
                let payload: [String: Any] = [
                    "data": data.base64EncodedString(),
                    "offset": nextOffset,
                    "size": size,
                    "done": nextOffset >= size || data.isEmpty
                ]
                DispatchQueue.main.async {
                    call.resolve(payload)
                }
            } catch {
                DispatchQueue.main.async {
                    call.reject("Could not read media file", "read_failed", error)
                }
            }
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString),
                  UIApplication.shared.canOpenURL(url) else {
                call.resolve(["opened": false])
                return
            }
            UIApplication.shared.open(url, options: [:]) { success in
                call.resolve(["opened": success])
            }
        }
    }

    private func mediaCacheDirectory() -> URL {
        let base = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        let directory = base.appendingPathComponent("attach-media", isDirectory: true)
        try? FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        return directory
    }

    private func pruneMediaCache(_ directory: URL) {
        let cutoff = Date().addingTimeInterval(-15 * 60)
        guard let items = try? FileManager.default.contentsOfDirectory(
            at: directory,
            includingPropertiesForKeys: [.contentModificationDateKey],
            options: []
        ) else { return }
        for item in items {
            let modified = (try? item.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? Date()
            if modified < cutoff {
                try? FileManager.default.removeItem(at: item)
            }
        }
    }

    private func imagePixelWidth(_ data: Data) -> Int? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] else {
            return nil
        }
        return (props[kCGImagePropertyPixelWidth] as? NSNumber)?.intValue
    }

    private func imagePixelHeight(_ data: Data) -> Int? {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil),
              let props = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any] else {
            return nil
        }
        return (props[kCGImagePropertyPixelHeight] as? NSNumber)?.intValue
    }

    private func sanitizeFileName(_ raw: String?, fallback: String = "photo.jpg") -> String {
        let candidate = (raw ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        var name = candidate.isEmpty ? fallback : (candidate as NSString).lastPathComponent
        if name.isEmpty || name == "." || name == ".." {
            name = fallback
        }
        if (name as NSString).pathExtension.isEmpty {
            let fallbackExt = (fallback as NSString).pathExtension
            name += "." + (fallbackExt.isEmpty ? "jpg" : fallbackExt)
        }
        return name
    }

    private func writeVideoToLibrary(data: Data, fileName: String, call: CAPPluginCall) {
        let fileURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(UUID().uuidString)-\(fileName)")
        do {
            try data.write(to: fileURL, options: .atomic)
        } catch {
            call.reject("Could not prepare video for saving", "save_failed", error)
            return
        }

        PHPhotoLibrary.shared().performChanges({
            let request = PHAssetCreationRequest.forAsset()
            let options = PHAssetResourceCreationOptions()
            options.originalFilename = fileName
            options.shouldMoveFile = true
            request.addResource(with: .video, fileURL: fileURL, options: options)
        }, completionHandler: { success, error in
            try? FileManager.default.removeItem(at: fileURL)
            DispatchQueue.main.async {
                if success {
                    call.resolve(["saved": true])
                } else {
                    call.reject("Could not save video to Photos", "save_failed", error)
                }
            }
        })
    }

    private func writeToLibrary(data: Data, fileName: String, call: CAPPluginCall) {
        let fileURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("\(UUID().uuidString)-\(fileName)")
        do {
            try data.write(to: fileURL, options: .atomic)
        } catch {
            call.reject("Could not prepare image for saving", "save_failed", error)
            return
        }

        PHPhotoLibrary.shared().performChanges({
            let request = PHAssetCreationRequest.forAsset()
            let options = PHAssetResourceCreationOptions()
            options.originalFilename = fileName
            request.addResource(with: .photo, fileURL: fileURL, options: options)
        }, completionHandler: { success, error in
            try? FileManager.default.removeItem(at: fileURL)
            DispatchQueue.main.async {
                if success {
                    call.resolve(["saved": true])
                } else {
                    call.reject("Could not save image to Photos", "save_failed", error)
                }
            }
        })
    }
}
