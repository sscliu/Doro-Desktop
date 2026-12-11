// Build the macOS icon from the existing transparent Doro artwork.
import AppKit

let artwork = NSImage(contentsOfFile: CommandLine.arguments[1])!
let canvas = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024,
    bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
    colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: canvas)
let peach = NSColor(srgbRed: 1, green: 209.0/255, blue: 223.0/255, alpha: 1)
let tile = NSBezierPath(roundedRect: NSRect(x: 0, y: 0, width: 1024, height: 1024),
                        xRadius: 222, yRadius: 222)
NSGradient(colors: [peach.blended(withFraction: 0.51, of: .white)!, peach,
                    peach.blended(withFraction: 0.12, of: .white)!])!.draw(in: tile, angle: -90)
NSGraphicsContext.current!.imageInterpolation = .high
artwork.draw(in: NSRect(x: 82, y: 90, width: 860, height: 836))
try canvas.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
