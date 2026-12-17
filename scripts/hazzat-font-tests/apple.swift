import AppKit
import CoreText
func font(_ file:String, _ sz:CGFloat=2048)->CTFont {
 let g=CGFont(CGDataProvider(url: URL(fileURLWithPath:file) as CFURL)!)!
 return CTFontCreateWithGraphicsFont(g,sz,nil,nil)
}
let sources=["baseline/Hazzat_Arabic.ttf","Candidate.ttf"]
let old=font(sources[0]), new=font(sources[1])
func line(_ s:String,_ f:CTFont,_ color:NSColor = .black)->CTLine{
 let style=NSMutableParagraphStyle();style.baseWritingDirection = .rightToLeft
 return CTLineCreateWithAttributedString(NSAttributedString(string:s,attributes:[.font:f,.paragraphStyle:style,.foregroundColor:color]))
}
func width(_ s:String,_ f:CTFont)->Int{
 Int(CTLineGetTypographicBounds(line(s,f),nil,nil,nil).rounded())
}
var count=0
for (i,ch) in "منتاخهع/،ـأ×÷‘".enumerated() {
 for sep in [" ","\u{00a0}"," م","","م","ن","ت","ا"]{
  let s="م"+String(ch)+sep
  let diff=width(s,new)-width(s,old)
  let expected=[" ","\u{00a0}"," م",""].contains(sep) ? [0,0,0,0,80,280,490,0,0,0,0,50,240,450][i]:0
  precondition(diff==expected,"Unexpected width for "+s)
  count+=1
 }
}
print(count,"Core Text widths passed")
let canvas=NSImage(size:NSSize(width:1090,height:848))
canvas.lockFocus()
NSColor.white.setFill();NSRect(x:0,y:0,width:1090,height:848).fill()
let navy=NSColor(red:0.08,green:0.19,blue:0.28,alpha:1)
let red=NSColor(red:0.57,green:0.15,blue:0.21,alpha:1)
func draw(_ s:String,_ x:CGFloat,_ y:CGFloat,_ sz:CGFloat) {
 (s as NSString).draw(at:NSPoint(x:x,y:y),withAttributes:[.font:NSFont.boldSystemFont(ofSize:sz),.foregroundColor:navy])
}
draw("Arabic Hazzat    /    Stack clearance",34,780,32)
draw("Current",405,721,22);draw("Proposed",795,721,22)
for (i,pair) in [("Regular · 6","ه "),("Regular · 7","ع "),("Psalm 151 · short 6","م÷ "),("Short · 7","‘ ")].enumerated(){
 let y=CGFloat(590-158*i)
 draw(pair.0,34,y-15,20)
 for (j,src) in sources.enumerated(){
  var right=CGFloat(568+390*j)
  for (text,f,c) in [(pair.1,font(src,98),red),("ـي",font("baseline/NotoNaskhArabic-Regular.ttf",98),navy)]{
   let l=line(text,f,c)
   right-=CGFloat(CTLineGetTypographicBounds(l,nil,nil,nil))
   let ctx=NSGraphicsContext.current!.cgContext
   ctx.textPosition=CGPoint(x:right,y:y)
   CTLineDraw(l,ctx)
  }
 }
}
canvas.unlockFocus()
try! NSBitmapImageRep(data:canvas.tiffRepresentation!)!.representation(using:.png,properties:[:])!.write(to:URL(fileURLWithPath:"Comparison.png"))
