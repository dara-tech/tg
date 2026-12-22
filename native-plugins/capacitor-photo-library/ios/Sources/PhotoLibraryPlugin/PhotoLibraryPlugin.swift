import Foundation
import Capacitor
import Photos

@objc(PhotoLibraryPlugin)
public class PhotoLibraryPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PhotoLibraryPlugin"
    public let jsName = "PhotoLibrary"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveVideo", returnType: CAPPluginReturnPromise)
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
