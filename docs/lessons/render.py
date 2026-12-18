from PIL import Image,ImageDraw,ImageFont
from math import sin,cos,pi
import subprocess
lessons=[
("The three layers",["Mira clicks a print in Folio.","JavaScript asks Express for the catalog.","SQLite returns the stored product rows.","The browser turns JSON into print cards."],["Browser","Express","SQLite"],["Click","GET /api/products","SELECT","JSON"]),
("Signing in",["Mira sends her username and password over HTTPS.","Express derives a hash with the stored salt.","A match creates a session with an expiry time.","The browser receives an HttpOnly cookie."],["Browser","Express","SQLite"],["POST /api/login","scrypt","Session digest","Cookie"]),
("REST in Relay",["POST creates a task in a project.","GET reads the board and its tasks.","PATCH moves one task into review.","DELETE removes the task and its comments."],["Client","Task API","SQLite"],["POST","GET","PATCH","DELETE"]),
("Inside checkout",["The bag sends item IDs, prices and quantities.","Express checks the cart against database prices.","One transaction saves the order and reduces stock.","Only a successful commit returns an order ID."],["Bag","Orders API","SQLite"],["Review","Validate","Commit","201 Created"]),
("Live collaboration",["Two signed-in teammates open WebSockets.","Mira moves a card using an HTTP PATCH.","Relay checks membership and sends a change event.","Sam fetches the board to see the new status."],["Mira","Relay","Sam"],["Connect","PATCH","Event","GET board"])]
ink='#142c39'
def font(n):return ImageFont.truetype('C:/Windows/Fonts/segoeuib.ttf',n)
big,body,small=font(46),font(26),font(21)
for k,(title,lines,nodes,tags) in enumerate(lessons):
    out=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','960x540','-r','24','-i','-','-c:v','libx264','-threads','2','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',str(k+1)+'.mp4'],stdin=subprocess.PIPE)
    for frame in range(384):
        step=frame//96
        t=frame%96/96
        im=Image.new('RGB',(960,540),'#faf8f2')
        d=ImageDraw.Draw(im)
        def text(x,y,s,f=body,c=ink):d.text((x,y),s,font=f,anchor='mm',fill=c)
        text(480,45,title,big)
        for j in range(4):d.rounded_rectangle((80+j*202,94,272+j*202,100),3,fill='#167961' if step>=j else '#d6dfde')
        for x in [150,530]:d.line((x,262,x+280,262),fill='#b3c5c0',width=4)
        for j,x in enumerate([100,480,860]):
            if not j or (j==2 and k==4):
                direction=1 if not j else -1
                y=234+4*sin(t*pi*4)
                def line(points):d.line([(x+direction*a,y+b) for a,b in points],fill=ink,width=5,joint='curve')
                line([(0,27),(0,89),(-24,116)])
                line([(0,89),(24,116)])
                line([(-30,69),(0,43),(28,52),(48,22+17*sin(t*pi*4))])
                d.ellipse((x-29,y-29,x+29,y+29),fill='#f7c97d',outline=ink,width=4)
                for a in [-6,12]:d.ellipse((x+direction*a-2,y-7,x+direction*a+2,y-3),fill=ink)
                d.arc((x-10,y-4,x+11,y+14),10,170,fill=ink,width=3)
            else:
                for h in range(3):
                    y=203+h*44
                    d.rounded_rectangle((x-70,y,x+70,y+39),9,fill=ink)
                    d.ellipse((x+40,y+14,x+51,y+25),fill='#85e5b5')
            text(x,390,nodes[j])
        a,b=([(0,1),(0,1),(1,2),(2,1)] if k==4 else [(0,1),(1,2),(2,1),(1,0)])[step]
        if k==0:a,b=[(0,1),(0,1),(2,1),(1,0)][step]
        if k==2:a,b=0,1
        if k==3:a,b=[(0,1),(1,2),(1,2),(1,0)][step]
        if k==1:a,b=[(0,1),(0,1),(1,2),(1,0)][step]
        x=100+380*(a+(b-a)*(.19+.62*(1-cos(pi*t))/2))
        d.ellipse((x-11,251,x+11,273),fill='#d55228')
        text(100+190*(a+b),157,tags[step],small,'#126451')
        d.rectangle((0,438,960,540),fill=ink)
        text(480,486,lines[step],body,'white')
        out.stdin.write(im.tobytes())
    out.stdin.close()
    assert out.wait()==0

