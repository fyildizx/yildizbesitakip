from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import mimetypes
root=Path('assets/web')
def handler(route):
    u=urlparse(route.request.url)
    f=root/u.path.lstrip('/')
    if u.hostname=='127.0.0.1' and f.is_file():
        route.fulfill(body=f.read_bytes(),content_type=(mimetypes.guess_type(str(f))[0] or 'text/plain')+('' if f.suffix=='.png' else ';charset=utf-8'))
    else:route.abort()
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':412,'height':810},has_touch=True,is_mobile=True,locale='tr-TR')
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.route('**/*',handler)
    pg.goto('http://127.0.0.1:8190/index.html')
    pg.wait_for_timeout(300)
    pg.evaluate("""() => {
        for(let [k,v] of Object.entries({sayi:12,kg:300,hedef:500,artis:1.2,hb_yem:100,hb_arpa:45,hb_saman:30})) localStorage['isletme_1_p1_'+k]=v;
        gelistiriciGiris();
    }""")
    pg.wait_for_timeout(400)
    pg.evaluate("""() => {
        document.getElementById('headerIsletmeAdi').innerText='Örnek İşletme';
        document.getElementById('syncMetin').innerText='Eşitlendi · Kurtarma arşivi var';
    }""")
    for w,h in [(412,810),(320,540),(360,640),(390,740),(430,860),(640,288),(412,360)]:
        pg.set_viewport_size({'width':w,'height':h})
        pg.wait_for_timeout(450)  # let the previous tap's 200 ms press transition finish
        m=pg.evaluate("""() => {
          const q=s=>document.querySelector(s);
          const controls=[q('#btnBildirimZili'),q('#menuToggle'),...document.querySelectorAll('#besiModulu>.sekme-menu>button')];
          const bounds=controls.map(c=>{const r=c.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
            return [c.innerText.trim()||c.id,r.x,r.y,r.right,r.bottom,c.contains(document.elementFromPoint(x,y)),c.scrollWidth-c.clientWidth]});
          return {width:document.documentElement.scrollWidth,height:innerHeight,buttons:bounds};
        }""")
        print('Viewport',w,h,m,flush=True)
        assert len(m['buttons'])==8
        for key,x,y,right,bottom,hit,overflow in m['buttons']:
            assert hit and x>=0 and y>=0 and right<=w+0.5 and bottom<=h+0.5, key
            assert right-x>=43.9 and bottom-y>=43.9,key
        if h>500:
            pg.locator('#menuToggle').tap()
            pg.wait_for_timeout(120)
            box=pg.locator('#accountMenu').bounding_box()
            assert box and box['x']>=0 and box['y']+box['height']<=h
            pg.locator('#menuToggle').tap()
        if w in (320,412) and h>500:
            for index in [1,2,3,4,5,0]:
                btn=pg.locator('#besiModulu>.sekme-menu>button').nth(index)
                btn.tap(timeout=2500)
                assert 'aktif' in btn.get_attribute('class').split()
    assert not errors,errors
    b.close()
