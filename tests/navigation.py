import subprocess,os,time
from playwright.sync_api import sync_playwright
S=lambda d,p:subprocess.Popen(['node','../node_modules/next/dist/bin/next','start','-p',str(p)],cwd=d,stdout=open(d+'.log','a'),stderr=subprocess.STDOUT)
h=S('hub',3000);m=S('pricing',3001);time.sleep(4)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page();pg.set_default_timeout(4000); errs=[];docs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)[:200])); pg.on('request',lambda r:docs.append(1) if r.is_navigation_request() else None)
    def st(l): print(f'{l:28}|',pg.evaluate("document.body.innerText").replace('\n',' / ')[:170],'| docs',len(docs),'|',errs[-2:]); errs.clear()
    pg.goto('http://localhost:3000/');pg.wait_for_timeout(1000);pg.click('#side');st('home')
    pg.click('#pricing');pg.wait_for_timeout(1500);st('nav module (badge?)')
    pg.click('#act');pg.wait_for_timeout(1200);st('server action')
    pg.goto('http://localhost:3000/pricing');pg.wait_for_timeout(2000);st('F5 direct /pricing')
    try: pg.click('#mod',timeout=1500);pg.wait_for_timeout(200);st('interactif apres F5')
    except Exception as e: print('EXC mod',str(e)[:90])
    # redeploiement isole
    if os.environ.get('REDEP'):
        pg.goto('http://localhost:3000/');pg.wait_for_timeout(800);pg.click('#side')
        m.terminate();m.wait()
        src=open('pricing/app/pricing/page.js').read();open('pricing/app/pricing/page.js','w').write(src.replace('MODULE PRICING','MODULE V2'))
        subprocess.run(['node','../node_modules/next/dist/bin/next','build'],cwd='pricing',capture_output=True);m=S('pricing',3001);time.sleep(4)
        pg.click('#pricing');pg.wait_for_timeout(1500);st('module redeploye seul')
        open('pricing/app/pricing/page.js','w').write(src)
    m.terminate();m.wait()
    pg.goto('http://localhost:3000/');pg.wait_for_timeout(800);st('module coupe: home')
    pg.click('#pricing');pg.wait_for_timeout(2500);st('module coupe: clic')
    b.close()
h.terminate()
