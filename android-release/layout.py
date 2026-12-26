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
    b=pw.chromium.launch(executable_path=__import__('shutil').which('google-chrome') or '/usr/bin/chromium',args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':412,'height':810},has_touch=True,is_mobile=True,locale='tr-TR')
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.route('**/*',handler)
    pg.add_init_script("""{
        if(location.hostname==="127.0.0.1" && !localStorage.getItem('isletmeListesi')){
          localStorage.setItem('isletmeListesi',JSON.stringify([
           {id:'1',ad:'Çınar Çiftliği',tur:'besi'},{id:'2',ad:'Yeşil Vadi',tur:'besi'}]));
          localStorage.setItem('aktifIsletmeId','1');
          localStorage.setItem('isletme_1_patokSayisi','1');
          localStorage.setItem('isletme_2_patokSayisi','1');
          localStorage.setItem('isletme_2_p1_sayi','22');
        }
    }""")
    pg.goto('http://127.0.0.1:8190/index.html')
    pg.wait_for_timeout(300)
    pg.evaluate("""() => {
        for(let [k,v] of Object.entries({sayi:12,kg:300,hedef:500,artis:1.2,alisTarihi:v21AddDays(v21Today(),-30),aylikArtis:36,pt_yem:48,pt_arpa:36,pt_saman:24})) localStorage['isletme_1_p1_'+k]=v;
        gelistiriciGiris();
    }""")
    pg.wait_for_timeout(400)
    pg.screenshot(path="start.png")
    pg.evaluate("""() => {
        if(document.getElementById('headerIsletmeAdi').innerText!=='Çınar Çiftliği')throw Error('initial farm');
        document.getElementById('syncMetin').innerText='Örnek çiftlik verileri';
    }""")
    for w,h in [(412,810),(320,540),(360,640),(390,740),(430,860),(640,288),(412,360)]:
        pg.set_viewport_size({'width':w,'height':h})
        pg.wait_for_timeout(450)  # let the previous tap's 200 ms press transition finish
        m=pg.evaluate("""() => {
          const q=s=>document.querySelector(s);
          const controls=[q('#btnIsletmeSecici'),q('#btnBildirimZili'),q('#menuToggle'),...document.querySelectorAll('#besiModulu>.sekme-menu>button')];
          const bounds=controls.map(c=>{const r=c.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
            return [c.innerText.trim()||c.id,r.x,r.y,r.right,r.bottom,c.contains(document.elementFromPoint(x,y)),c.scrollWidth-c.clientWidth]});
          return {width:document.documentElement.scrollWidth,height:innerHeight,buttons:bounds};
        }""")
        print('Viewport',w,h,m,flush=True)
        assert len(m['buttons'])==9
        assert m['width']<=w+1,m
        if h>500:
            assert '167 gün' in pg.locator('#plan_1').inner_text()
            assert "30 gündür sende" in pg.locator("#plan_1").inner_text()
            assert pg.locator('#p1_hb_misir').is_hidden()
            assert pg.locator('#p1_hb_arpa').is_visible()
        for key,x,y,right,bottom,hit,overflow in m['buttons']:
            assert hit and x>=0 and y>=0 and right<=w+0.5 and bottom<=h+0.5, key
            assert right-x>=43.9 and bottom-y>=43.9,key
        if h>500:
            pg.screenshot(path=f'main-{w}.png')
            pg.locator('#btnIsletmeSecici').tap(timeout=3000)
            pg.wait_for_timeout(350)
            assert pg.locator('#isletmeModal').is_visible()
            assert pg.locator('.ws-aktif').count()==1
            assert pg.locator('.ws-item-actions:visible').count()==0
            pg.screenshot(path=f'farms-{w}.png')
            pg.locator('#farmManage').tap(timeout=3000)
            assert pg.locator('.ws-item-actions:visible').count()==2
            pg.locator('#farmManage').tap(timeout=3000)
            pg.locator('#farmAdd').tap(timeout=3000)
            assert pg.locator('#farmForm').is_visible()
            pg.locator('#isletmeForm_vazgecBtn').tap(timeout=3000)
            assert pg.locator('#farmForm').is_hidden()
            pg.locator('#isletmeModal .modal-close').tap(timeout=3000)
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
    pg.set_viewport_size({'width':360,'height':700})
    for expected,heads in [('Yeşil Vadi','22'),('Çınar Çiftliği','12')]:
        pg.locator('#btnIsletmeSecici').tap(timeout=3000)
        with pg.expect_navigation(wait_until="domcontentloaded",timeout=5500):
            pg.locator('.ws-item:not(.ws-aktif) .ws-item-main').tap(timeout=3000)
        pg.wait_for_timeout(350)
        pg.evaluate('gelistiriciGiris()')
        pg.wait_for_timeout(300)
        assert pg.locator('#headerIsletmeAdi').inner_text()==expected
        assert pg.locator('#p1_sayi').input_value()==heads
    pg.set_viewport_size({'width':360,'height':720})
    pg.evaluate("document.getElementById('syncMetin').innerText='Örnek çiftlik verileri'")
    pg.locator('.extra-feeds summary').first.tap()
    pg.locator('#p1_hb_misir').fill('12')
    pg.locator('.extra-feeds summary').first.tap()
    pg.locator('#p1_aylikArtis').fill('45')
    assert '134 gün' in pg.locator('#plan_1').inner_text()
    assert '10 kg/baş' in pg.locator('#p1_toplam').inner_text()
    pg.reload()
    pg.evaluate('window.scrollTo(0,0)')
    pg.wait_for_timeout(350)
    pg.evaluate("gelistiriciGiris()")
    pg.wait_for_timeout(350)
    assert pg.locator('#p1_hb_misir').is_visible()
    assert pg.locator('#p1_hb_misir').input_value()=='12'
    assert pg.locator('#p1_aylikArtis').input_value()=='45'
    for k in ['#p1_hb_arpa','#p1_hb_yem','#p1_hb_saman','#p1_hb_misir','#p1_aylikArtis']:
        pg.locator(k).tap(timeout=2500)
        assert pg.evaluate('(k)=>document.activeElement.id===k.slice(1)',k),k
    pg.locator('.patok-mini-btn').nth(1).tap()
    assert '134 Gün' in pg.locator('#finans_sonuc_p1').inner_text()
    pg.screenshot(path="qa-finance.png")
    pg.locator('.patok-mini-btn').nth(2).tap()
    pg.locator('#tartim_kg_1').fill('310')
    pg.locator('#p1_tab_tartim button').first.tap()
    assert pg.locator('#p1_kg').input_value()=='310'
    pg.locator('.patok-mini-btn').nth(0).tap()
    pg.locator('#priceToggle').tap()
    assert pg.locator('#guncelEtFiyati').is_visible()
    pg.locator('#priceToggle').tap()
    pg.locator('#btnBildirimZili').tap()
    assert pg.locator('#uyariModal').is_visible()
    pg.locator('#uyariModal .modal-close').tap()
    print("Farm selection and return OK",flush=True)
    pg.set_default_timeout(4000)
    pg.evaluate("""() => {
      aktifIsletme.tur='karma';isletmeTuruUygula();
      v21Write('inekler',[{kupe:'TR-01',durum:'Sağmal',irk:'Holstein',laktasyon:2},{kupe:'TR-02',durum:'Sağmal',irk:'Simental'},{kupe:'TR-03',durum:'Düve'},{kupe:'TR-04',durum:'Buzağı',dogum:v21AddDays(v21Today(),-25)}]);
      v21Write('v21Milk',[10,12,12,14,12,13,13].map((am,i)=>({id:'test'+i,kupe:'TR-01',tarih:v21AddDays(v21Today(),i-6),am,pm:i===6?0:9,discard:0})));
      v21Write('v21Rations',[{group:'Sağmal',items:{arpa:6,yem:10,saman:4}}]);
      v21Refresh();window.scrollTo(0,0);
    }""")
    pg.locator('#btn-damizlikModulu').tap()
    pg.wait_for_timeout(400)
    assert pg.locator('.herd-animal').count()==4
    pg.locator('#v21Find').fill('simental')
    assert pg.locator('.herd-animal').count()==1
    pg.locator('#v21Find').fill('')
    pg.locator('.herd-animal [data-do=milk]').first.tap()
    assert pg.locator('#v21AM').input_value()=='13'
    pg.locator('#v21PM').fill('10')
    pg.locator('#v21Discard').fill('2')
    pg.locator('#v21Milk .btn-primary').tap()
    assert '21 L' in pg.locator('#milkDaily').inner_text()
    assert pg.evaluate("v21Read('v21Milk').length")==7
    pg.locator('#go-inekKayitSekmesi').tap()
    assert '23 L' in pg.locator('.herd-hero').inner_text()
    pg.locator('.herd-animal [data-do=health]').nth(1).tap()
    assert pg.locator('#v21HealthCow').input_value()=='TR-02'
    pg.wait_for_timeout(1600)
    nav=pg.locator('#damizlikModulu>.sekme-menu>button')
    assert nav.count()==8
    for w in [390,320,360,412]:
        pg.set_viewport_size({'width':w,'height':760})
        for i in [0,1,2,3,4,5,6,7]:
            nav.nth(i).tap()
            pg.wait_for_timeout(240)
            assert 'aktif' in nav.nth(i).get_attribute('class').split()
            if i==0:assert pg.locator('.herd-title h3').bounding_box()['height']<36
            if i==2:assert '8 kg/baş/gün' in pg.locator('#feedDaily').inner_text()
            if w in [390,320] and i<3:pg.screenshot(path=f"qa-herd-{w}-{i}.png")
            m=pg.evaluate("""()=>[document.documentElement.scrollWidth, ...[...document.querySelectorAll('#damizlikModulu>.sekme-menu>button')].map(b=>{let r=b.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth+1&&r.height>=44&&r.width>=44&&b.scrollWidth<=b.clientWidth+1})]""")
            print('Herd',w,i,m,flush=True)
            assert m[0]<=w+1 and all(m[1:]),m
    nav.first.tap()
    pg.locator('.herd-stats summary').tap()
    assert pg.locator('.herd-stats .milk-graph i').count()==7
    pg.locator('.herd-stats').screenshot(path='qa-chart.png')
    pg.locator('.herd-stats summary').tap()
    pg.locator('.herd-animal').first.screenshot(path='qa-card.png')
    pg.locator('.herd-chips button').nth(3).tap()
    assert pg.locator('.herd-animal').count()==1
    assert '25 günlük' in pg.locator('.herd-animal').inner_text()
    pg.locator('.herd-animal [data-do=more]').tap()
    pg.locator('.herd-animal [data-do=edit]').tap()
    assert pg.locator('#inekKupe').input_value()=='TR-04'
    pg.locator('#herdForm .herd-light').tap()
    pg.locator('.herd-title button').tap()
    pg.locator('#inekKupe').fill('TR-05')
    pg.locator('#herdForm .btn-primary').tap()
    assert pg.evaluate("v21Read('inekler').length")==5
    assert '20 kg sabit' in pg.locator('.herd-alerts').text_content()
    nav.nth(2).tap()
    assert '6,67 kg/baş' in pg.locator('#feedDaily').inner_text()
    pg.locator('#damizlikRasyonSekmesi .btn-primary').first.tap()
    assert pg.locator('.herd-warning').count()==0
    pg.evaluate("window.scrollTo(0,0)")
    pg.locator('#btn-besiModulu').tap()
    pg.locator('.patok-mini-btn').first.tap()
    pg.locator('#plan_1 footer button').tap()
    assert pg.locator('#p1_alisTarihi').is_visible()
    pg.locator('.patok-mini-btn').nth(2).tap()
    assert 'önceki tartım' in pg.locator('#tartim_ozet_p1').inner_text()
    pg.locator('.patok-mini-btn').nth(1).tap()
    pg.locator('#p1_alisKg').fill('268')
    pg.locator('#p1_alisKg').blur()
    pg.set_viewport_size({'width':360,'height':760})
    pg.locator('.patok-mini-btn').nth(2).tap()
    assert 'Plan farkı' in pg.locator('#tartim_ozet_p1').inner_text()
    pg.locator('#tartim_ozet_p1').screenshot(path='qa-growth.png')
    pg.locator('#btn-damizlikModulu').tap()
    nav.first.tap()
    pg.locator('.milk-next').tap()
    assert pg.locator('.herd-animal').count()==2
    assert 'TR-01' not in pg.locator('#inekListesiAlan').inner_text()
    pg.locator('#v21Filter').select_option('')
    pg.locator('.herd-animal [data-do=more]').first.tap()
    assert 'Sağım' in pg.locator('.life-log').first.inner_text()
    pg.locator('.life-log').first.screenshot(path='qa-cow.png')
    nav.nth(3).tap()
    pg.locator('#sutSatisTarih').fill(pg.evaluate('v21Today()'))
    pg.locator('#saleLive button').tap()
    assert pg.locator('#sutSatisToplam').input_value()=='23'
    pg.locator('#sutMandiraLt').fill('20')
    pg.locator('#sutMandiraFiyat').fill('25')
    assert '500 ₺' in pg.locator('#saleLive').inner_text()
    assert '1 L' in pg.locator('#saleLive').inner_text()
    pg.locator('#saleLive').screenshot(path='qa-sale.png')
    nav.nth(2).tap()
    pg.locator('#supply-dam summary').tap()
    for width in [320,390,412]:
        pg.set_viewport_size({'width':width,'height':780})
        for d in [30,14,7]:
            pg.locator(f'#supply-dam button[data-days="{d}"]').tap()
            assert str(d)+' gün' in pg.locator('#order-dam').inner_text()
            assert pg.evaluate('document.documentElement.scrollWidth')<=width+1
        if width==390:pg.locator('#supply-dam').screenshot(path='qa-order.png')
    pg.evaluate("window.scrollTo(0,0)")
    pg.locator('#btn-besiModulu').tap()
    pg.locator('#besiModulu>.sekme-menu>button').nth(1).tap()
    pg.locator('#supply-besi summary').tap()
    assert pg.locator('#order-besi').inner_html()==pg.locator('#order-dam').inner_html()
    print("1.2.7 stock, milk balance, animal history and growth OK",flush=True)
    pg.locator('#besiModulu>.sekme-menu>button').first.tap()
    pg.locator('.patok-mini-btn').nth(3).tap()
    pg.locator('#kupe_no_1').fill('B-01')
    pg.locator('#tagPrice_1').fill('83000')
    pg.locator('#tagFeed_1').fill('10400')
    pg.locator('#tagExtra_1').fill('325')
    pg.locator('[onclick="kupeKaydet(1)"]').tap()
    card=pg.locator('.unit-card').filter(has_text='B-01').first
    assert '93.725' in card.inner_text(),card.inner_text()
    pg.locator('#p1_tab_kupe .dispatch summary').tap()
    assert 'B-01' in pg.locator('#dispatch_1').inner_text()
    for width in [320,390,412]:
        pg.set_viewport_size({'width':width,'height':780})
        assert pg.evaluate('document.documentElement.scrollWidth')<=width+1
        if width==390:card.screenshot(path='qa-tag.png')
    pg.locator('#btnBildirimZili').tap()
    assert pg.locator('#todayBoard .job').count()>0
    pg.locator('#todayBoard').screenshot(path='qa-today.png')
    print('1.2.8 tag, dispatch and daily tasks OK',flush=True)
    if (root/'site.js').is_file():
        from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
        import functools,threading
        server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=str(root)))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        url='http://127.0.0.1:%d/'%server.server_port
        page=b.new_page()
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(url,wait_until='domcontentloaded')
        page.wait_for_function("navigator.serviceWorker.controller !== null",timeout=14000)
        page.context.set_offline(True)
        page.reload(wait_until='domcontentloaded')
        assert page.evaluate("document.documentElement.dataset.login==='web' && typeof todayBoard==='function' && typeof firebase.auth==='function'")
        assert 'APK indir' in page.locator('#app-version').text_content()
        server.shutdown()
        print('1.2.8 offline site OK',flush=True)
    assert not errors,errors
    print('Herd, milk, feed, duration and navigation OK')
    b.close()
