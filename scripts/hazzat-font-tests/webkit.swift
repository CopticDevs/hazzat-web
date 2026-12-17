import AppKit
import WebKit
let app=NSApplication.shared
class Driver:NSObject,WKNavigationDelegate {
 func webView(_ webView:WKWebView,didFinish navigation:WKNavigation!) { poll(webView) }
 func poll(_ web:WKWebView){
  DispatchQueue.main.asyncAfter(deadline:.now()+0.25){
   web.evaluateJavaScript("window.proofStatus || null"){ result,err in
    if let e=err {print(e);exit(2)}
    guard let r=result as? [String:Any] else {self.poll(web);return}
    guard r["checks"] as? Int == 112, let fail=r["failures"] as? [Any], fail.isEmpty else {print(r);exit(1)}
    web.evaluateJavaScript("""
    for(let modeIndex of [0,1,2,3]){
     choose(modeIndex);
     for(let o of [...$('group').options]){
      $('group').value=o.value;load();page=1e6;show();
      if(total && !$('body').children.length)throw Error(o.value)
     }
    }
    choose(2); true
    """){ok,err in
      guard ok as? Bool == true else {print(err as Any);exit(3)}
      print("112 WebKit width checks passed. All group navigation checks passed.");exit(0)
    }
   }
  }
 }
}
let web=WKWebView(frame:NSRect(x:0,y:0,width:1250,height:950))
let d=Driver()
web.navigationDelegate=d
let file=URL(fileURLWithPath:"Spacing.html")
web.loadFileURL(file,allowingReadAccessTo:file.deletingLastPathComponent())
DispatchQueue.main.asyncAfter(deadline:.now()+30){exit(2)}
app.run()
