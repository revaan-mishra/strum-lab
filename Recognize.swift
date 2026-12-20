import Vision
import PDFKit
let data = FileHandle.standardInput.readDataToEndOfFile()
func read(_ image: Data) throws {
 let request = VNRecognizeTextRequest()
 request.recognitionLevel = .accurate
 request.usesLanguageCorrection = false
 try VNImageRequestHandler(data:image).perform([request])
 for item in request.results ?? [] { if let text=item.topCandidates(1).first { print(text.string) } }
}
if data.starts(with: "%PDF".utf8), let pdf=PDFDocument(data:data) {
 for i in 0..<min(8,pdf.pageCount) {
  guard let page=pdf.page(at:i) else {continue}
  if let s=page.string,s.count>40 {print(s)}
  else if let t=page.thumbnail(of:NSSize(width:1800,height:2200),for:.mediaBox).tiffRepresentation {try? read(t)}
 }
} else { do {try read(data)} catch {exit(1)} }
