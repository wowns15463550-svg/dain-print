# 예시 표지 · 보고서 (모두 우리가 새로 그린 것)
from PIL import Image,ImageDraw,ImageFont
import math
P="/usr/share/fonts/opentype/noto/NotoSansCJK-"
f=lambda s,b="Black":ImageFont.truetype(P+b+".ttc",s,index=1)
import os
if not os.path.exists(P+"Black.ttc"): f=lambda s,b="Bold":ImageFont.truetype(P+("Bold" if b in("Black","Bold") else "Regular")+".ttc",s,index=1)
W,H=1448,2048
def cover(n,bg,dk,ac,sub,en,draw,lv):
    i=Image.new("RGB",(W,H),bg);d=ImageDraw.Draw(i);draw(d,bg,dk,ac)
    d.text((112,110),"실전 모의고사",font=f(66,"Bold"),fill="#fff");d.text((98,180),sub,font=f(330),fill="#fff");d.text((112,585),en,font=f(58,"Bold"),fill=ac)
    d.rounded_rectangle((112,1830,420,1930),50,fill="#fff");d.text((158,1845),lv,font=f(50,"Bold"),fill=dk);d.text((1080,1850),"DAIN BOOKS",font=f(40,"Bold"),fill="#fff");i.save(f"w{n}_f.png")
    s=Image.new("RGB",(H,150),bg);e=ImageDraw.Draw(s);e.rectangle((0,0,150,150),fill=ac);e.text((210,32),f"실전 모의고사  {sub}",font=f(72,"Bold"),fill="#fff");e.text((1690,48),"DAIN BOOKS",font=f(44,"Bold"),fill="#fff");s.save(f"w{n}_sp.png")
def math_(d,b,k,a):
    d.ellipse((330,820,1230,1720),outline="#fff",width=16);d.polygon([(780,820),(390,1495),(1170,1495)],outline=a,width=20);d.line((780,820,780,1720),fill="#fff",width=8);d.ellipse((740,1230,820,1310),fill=a)
    for i in range(9): d.line((0,760+i*130,W,760+i*130),fill=k,width=2);d.line((60+i*170,740,60+i*170,1780),fill=k,width=2)
def kor(d,b,k,a):
    for i,(x,y,h) in enumerate([(150,900,840),(430,1020,720),(710,820,920),(990,1100,640)]): d.rectangle((x,y,x+220,y+h),fill=[k,a,"#fff",k][i]);d.rectangle((x+40,y+60,x+180,y+h-120),outline=[a,b,b,"#fff"][i],width=8)
def eng(d,b,k,a):
    d.ellipse((250,790,1200,1740),fill=k)
    for r in(.35,.7,1): d.ellipse((725-475*r,790,725+475*r,1740),outline=a,width=9)
    for y in(-.6,-.2,.2,.6): w=475*math.sqrt(1-y*y);d.line((725-w,1265+475*y,725+w,1265+475*y),fill=a,width=9)
def sci(d,b,k,a):
    im=d._image
    for t in(0,60,120):
        l=Image.new("L",(1300,1300),0);ImageDraw.Draw(l).ellipse((80,440,1220,860),outline=255,width=18);l=l.rotate(t);im.paste("#fff",(74,610),l)
    d.ellipse((614,1150,834,1370),fill=a);d.ellipse((250,1140,310,1200),fill=a);d.ellipse((1010,820,1070,880),fill=a)
cover(1,"#1E4BD2","#12308F","#FFD43B","수학","MATHEMATICS",math_,"고등 1")
cover(2,"#E4572E","#A93816","#FFE3A3","국어","KOREAN",kor,"고등 1")
cover(3,"#0E8F78","#08634F","#C9F26B","영어","ENGLISH",eng,"고등 1")
cover(4,"#3B2A78","#251852","#7FE3FF","과학","SCIENCE",sci,"고등 1")
# 보고서 첫 장 (A4, 왼쪽에 구멍)
i=Image.new("RGB",(1680,2376),"#FCFCFA");d=ImageDraw.Draw(i);d.rectangle((190,300,250,900),fill="#1E4BD2")
d.text((310,300),"2027년",font=f(80,"Bold"),fill="#5B6474");d.text((300,410),"사업 계획",font=f(190),fill="#15203B");d.text((300,640),"보고서",font=f(190),fill="#15203B")
for k,h in enumerate([200,290,260,390,470,430,610]): d.rectangle((310+k*170,1850-h,420+k*170,1850),fill="#1E4BD2" if k==6 else "#B9C8EE")
d.line((290,1852,1500,1852),fill="#15203B",width=6);d.text((310,2120),"다인 기획팀",font=f(64,"Bold"),fill="#15203B")
for k in range(34): y=int((9+k*8.4667)/297*2376);d.rectangle((44,y-16,76,y+16),fill="#3A3A3C")
i.save("rep.png")
