import ExpoModulesCore
import UIKit
import Vision

public class ReceiptOcrModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ReceiptOcr")

    // The photo's text, one string per printed row, top to bottom
    AsyncFunction("readRows") { (url: URL) -> [String] in
      let data = try Data(contentsOf: url)
      guard let image = UIImage(data: data) else { throw Exception(name: "NotAnImage", description: "That isn't a photo") }

      let request = VNRecognizeTextRequest()
      request.recognitionLevel = .accurate
      request.usesLanguageCorrection = false // it "corrects" prices and dish names
      try VNImageRequestHandler(data: data).perform([request])
      let found = request.results ?? []

      // Vision returns names and prices separately. Pair them by height, allowing for a tilted photo.
      let w = image.size.width, h = image.size.height // already turned the right way up
      let slopes = found.filter { $0.boundingBox.width > 0.15 }
        .map { (($0.topRight.y - $0.topLeft.y) * h) / (($0.topRight.x - $0.topLeft.x) * w) }
        .sorted()
      let slope = slopes.isEmpty ? 0 : slopes[slopes.count / 2]
      func level(_ o: VNRecognizedTextObservation) -> CGFloat {
        (o.topLeft.y + o.bottomRight.y) / 2 * h - slope * (o.topLeft.x + o.bottomRight.x) / 2 * w
      }

      var rows: [[VNRecognizedTextObservation]] = []
      for o in found.sorted(by: { level($0) > level($1) }) {
        if let last = rows.last?.last, abs(level(last) - level(o)) < (o.topLeft.y - o.bottomLeft.y) * h * 0.5 {
          rows[rows.count - 1].append(o)
        } else {
          rows.append([o])
        }
      }
      return rows.map { row in
        row.sorted { $0.boundingBox.minX < $1.boundingBox.minX }
          .compactMap { $0.topCandidates(1).first?.string }
          .joined(separator: "  ")
      }
    }
  }
}
