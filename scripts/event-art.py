"""Render the OMZETARA seasonal ribbons with Pillow."""
from math import sin, cos, pi
from pathlib import Path
from PIL import Image, ImageDraw

out = Path("public/events")
out.mkdir(exist_ok=True)
gold, cream, snow, red = "#ffc359", "#fff1be", "#fffafa", "#f34447"
for art, color in dict(clock="#102449", moon="#074744", eid="#075744", santa="#153c56", lantern="#86192a", flag="#8c1631", lotus="#422e62", candle="#243659", city="#153f63", bali="#463252").items():
    frames = []
    for i in range(36):
        t = i*pi/18
        im = Image.new("RGB",(960,360),color)
        d = ImageDraw.Draw(im)
        def oval(x,y,r,c,h=None):
            h=h or r
            d.ellipse(((x-r)*3,(y-h)*3,(x+r)*3,(y+h)*3),c)
        def poly(c,*pts):
            d.polygon([v*3 for v in pts],c)
        def line(c,w,*pts):
            d.line([v*3 for v in pts],c,int(w*3))
        for k in range(30):
            x,y=20+k*83%280,6+k*41%104
            r=1.8+1.4*sin(t+k)
            poly(cream,x-r,y,x-.5,y-.5,x,y-r*1.6,x+.5,y-.5,x+r,y,x+.5,y+.5,x,y+r*1.6,x-.5,y+.5)
        if art in ("clock","city"):
            for x in range(10,310,14):
                y=71+x*3%39
                poly("#081830",x,y,x+14,y,x+14,120,x,120)
                for j in range(y+4,120,7):
                    oval(x+4,j,1,gold)
            for x,y,offset,c in [(81,38,0,gold),(236,47,13,"#77dfff"),(156,29,23,red)]:
                f=((i+offset)%36)/36
                for k in range(23):
                    a=k*pi*2/23
                    r=(40+k%3*5)*(1-(1-f)**3)
                    u,v=cos(a)*r,sin(a)*r
                    b=.6+.4*f
                    line(c,2-1.99*f,x+b*u,y+b*v+25*f*f,x+u,y+v+25*f*f)
            if art=="clock":
                oval(158,63,42,gold)
                oval(158,63,39,color)
                for k in range(12):
                    a=k*pi/6
                    oval(158+33*cos(a),63+33*sin(a),1.6,cream)
                line(cream,3,144,49,158,63,158+29*sin(t),63-29*cos(t))
                oval(158,63,4,gold)
        if art in ("moon","lantern","eid"):
            if art=="moon":
                oval(158,55,43,cream)
                oval(174,43,39,color)
                oval(173,63+4*sin(t),4,gold)
            for k,x in enumerate([75,241] if art=="moon" else [85,160,235]):
                x+=5*sin(t+k)
                y=(42 if k==1 else 55)+3*cos(t+k)
                line(gold,1,x-4*sin(t+k),0,x,y)
                if art=="eid":
                    for s in [-1,1]:
                        poly(gold,x,y+19,x+s*9,y+19,x+s*18,y+57,x+s*9,y+51)
                    for a in range(4):
                        for b in range(4):
                            u,v=x+8*(a-b),y-32+8*(a+b)
                            poly([cream,"#90ce83",gold,"#33a974"][(a%2)*2+b%2],u,v,u+8,v+8,u,v+16,u-8,v+8)
                else:
                    line(gold,3,x,y,x,y+42)
                    oval(x,y,23,red if art=="lantern" else gold,26)
                    oval(x,y,14,"#ff9632",26)
                    oval(x,y,6,cream,26)
                    for v in [-24,24]:
                        line(gold,5,x-12,y+v,x+12,y+v)
        if art=="santa":
            for x in (54,92,226,264):
                for y in (60,78,96):
                    poly("#76bcb9",x-24,y+24,x,y-20,x+24,y+24)
                    poly(snow,x-12,y+2,x,y-20,x+12,y+2,x,y-3)
            oval(152,119,54,red,37)
            oval(152,73,35,snow,39)
            oval(152,60,29,"#ffbc8c",23)
            poly(red,116,46,128,16,164,7,197,34,181,29,186,46)
            oval(198,34,8,snow)
            line(snow,11,116,44,187,44)
            for x in (141,163):
                oval(x,58,2,color,3)
                oval(x,75,14,snow,8)
            oval(152,68,6,"#f47455")
            x=209+9*sin(2*t)
            line(red,17,185,111,x,75)
            oval(x,70,11,red,14)
            oval(x-10,73,5,red)
            line(snow,6,x-11,86,x+10,86)
            for k in range(47):
                oval(20+k*71%280+5*sin(t+k),(k*43+i*10/3)%120,1+k%3*.5,snow)
        if art=="flag":
            for x,y in [(60,35),(193,27),(119,12)]:
                line(cream,2,x,y,x,120)
                for j in range(85):
                    v=y+5*sin(t-j/14)+j*.1
                    line(red,2,x+j,v,x+j,v+22)
                    line(snow,2,x+j,v+22,x+j,v+44)
        if art=="bali":
            oval(159,54,42,gold)
            for x,n in [(100,4),(160,7),(220,4)]:
                for j in range(n):
                    y=97-j*12
                    r=36-j*4
                    poly("#14192f",x-r,y,x,y-26,x+r,y)
                line("#14192f",32,x,90,x,120)
        if art in ("lotus","candle"):
            for x in (98,160,222):
                y=(78 if x==160 else 94)+3*sin(t+x)
                oval(x,y+15,36,"#9078ac",2)
                if art=="lotus":
                    for k in range(-2,3):
                        u=x+15*k
                        poly("#ffa8b6" if k else cream,x,y,u-10,y-20,u,y-48+10*abs(k),u+10,y-20)
                    oval(x,y,9,gold,4)
                else:
                    line(cream,22,x,y-30,x,y+10)
                    oval(x,y-45,8,gold,12+3*sin(t+x))
                    oval(x,y-40,4,snow,6)
        frames.append(im.resize((320,120),Image.Resampling.LANCZOS))
    frames[0].save(out/(art+".png"))
    frames[0].save(out/(art+".gif"),save_all=True,append_images=frames[1:],loop=0,duration=90)
