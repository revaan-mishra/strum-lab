// Read words with positions from page images, on this Mac only (Apple Vision).
// Usage: words image.png ... → one JSON line per image: [[text, x0, y0, x1, y1], ...] in 0–1, top-left origin.
import Foundation
import Vision
for path in CommandLine.arguments.dropFirst() {
  var rows: [[Any]] = []
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = false
  request.minimumTextHeight = 0.006
  try? VNImageRequestHandler(url: URL(fileURLWithPath: path)).perform([request])
  for item in request.results ?? [] {
    guard let best = item.topCandidates(1).first else { continue }
    let text = best.string
    var at = text.startIndex
    while at < text.endIndex {
      while at < text.endIndex, text[at] == " " { at = text.index(after: at) }
      var end = at
      while end < text.endIndex, text[end] != " " { end = text.index(after: end) }
      if at < end, let box = (try? best.boundingBox(for: at..<end))??.boundingBox {
        rows.append([String(text[at..<end]), box.minX, 1 - box.maxY, box.maxX, 1 - box.minY])
      }
      at = end
    }
  }
  if let data = try? JSONSerialization.data(withJSONObject: rows), let line = String(data: data, encoding: .utf8) { print(line) }
}
