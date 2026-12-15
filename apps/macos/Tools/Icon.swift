// Generate the ICNS source set with Core Graphics; no font or SF Symbol dependencies.
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let folder = URL(fileURLWithPath: CommandLine.arguments[1])
let rgb = CGColorSpace(name: CGColorSpace.sRGB)!
func color(_ r: CGFloat, _ g: CGFloat, _ b: CGFloat) -> CGColor {
    CGColor(colorSpace: rgb, components: [r / 255, g / 255, b / 255, 1])!
}
for base in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let size = base * scale
        let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8,
                                bytesPerRow: 0, space: rgb, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.scaleBy(x: CGFloat(size) / 1024, y: CGFloat(size) / 1024)
        let rect = CGRect(x: 90, y: 90, width: 844, height: 844)
        context.addPath(CGPath(roundedRect: rect, cornerWidth: 192, cornerHeight: 192, transform: nil))
        context.clip()
        let sky = CGGradient(colorsSpace: rgb,
                             colors: [color(212, 58, 41), color(251, 97, 43), color(255, 193, 97)] as CFArray,
                             locations: [0, 0.58, 1])!
        context.drawLinearGradient(sky, start: CGPoint(x: 512, y: 90), end: CGPoint(x: 512, y: 934), options: [])
        let sun = color(255, 249, 224)
        context.setFillColor(sun)
        context.saveGState()
        context.clip(to: CGRect(x: 0, y: 444, width: 1024, height: 580))
        context.fillEllipse(in: CGRect(x: 259, y: 241, width: 506, height: 506))
        context.restoreGState()
        context.setStrokeColor(sun)
        context.setLineCap(.round)
        for (i, length) in [630, 408, 167].enumerated() {
            context.setLineWidth(49 - CGFloat(i * 4))
            let y = 378 - CGFloat(i * 92)
            context.move(to: CGPoint(x: 512 - CGFloat(length) / 2, y: y))
            context.addLine(to: CGPoint(x: 512 + CGFloat(length) / 2, y: y))
            context.strokePath()
        }
        let url = folder.appendingPathComponent("icon_\(base)x\(base)" + (scale == 2 ? "@2x" : "") + ".png")
        let output = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil)!
        CGImageDestinationAddImage(output, context.makeImage()!, nil)
        precondition(CGImageDestinationFinalize(output))
    }
}
