# 사무실 안의 그림들 (모니터 화면 · 일정표 · 시계 · 포스터 · 이름표): 우리가 그린 것
from PIL import Image,ImageDraw,ImageFont
F="/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
f=lambda s:ImageFont.truetype(F,s,index=1)
im=Image.new("RGB",(2048,2048),"#fff");d=ImageDraw.Draw(im)
R=lambda c,x,y,w,h:d.rectangle((x,y,x+w-1,y+h-1),fill=c)
UV={}
def reg(n,x,y,w,h): UV[n]=((x+2)/2048,1-(y+h-2)/2048,(x+w-2)/2048,1-(y+2)/2048)
# 화면 1: 판짜기
def doc(X,Y):
    reg("doc",X,Y,1000,580);R("#262B36",X,Y,1000,580);R("#191D26",X,Y,1000,40);R("#20252F",X,Y+40,70,540);R("#20252F",X+830,Y+40,170,540)
    for i in range(12): R("#4C7DFF" if i==2 else "#525B70",X+22,Y+62+i*42,26,22)
    R("#fff",X+130,Y+85,320,430);R("#F8F8F6",X+452,Y+85,320,430);R("#1E4BD2",X+130,Y+85,320,150);d.text((X+160,Y+125),"겨울방학",font=f(50),fill="#fff")
    for i in range(12):
        R("#B9C0CD",X+160,Y+265+i*19,150 if i%4==3 else 255,7)
        if i<9: R("#B9C0CD",X+482,Y+115+i*19,160 if i%4==2 else 255,7)
    R("#F2C230",X+482,Y+320,120,150);R("#D9527E",X+617,Y+320,120,150)
    for i,c in enumerate(["#00AEEF","#EC008C","#FFE600","#111"]): R(c,X+850,Y+65+i*40,130,26)
    for i in range(10): R("#454D60",X+850,Y+250+i*30,130 if i%3 else 80,12)
def lst(X,Y):
    reg("list",X,Y,1000,580);R("#F6F8FC",X,Y,1000,580);R("#0E1F55",X,Y,1000,60);d.text((X+24,Y+12),"주문 관리",font=f(28),fill="#fff");R("#E6ECF9",X,Y+60,180,520)
    for i in range(8): R("#1E4BD2" if i==0 else "#B4C1DF",X+26,Y+95+i*48,120,14)
    for i in range(10):
        R("#fff" if i%2 else "#EDF1FA",X+200,Y+90+i*47,780,43);R("#8D97AC",X+222,Y+106+i*47,120+(i*61)%90,12);R("#C0C7D6",X+470,Y+106+i*47,170,12);R(["#2FA36B","#F0A92C","#1E4BD2"][i%3],X+850,Y+101+i*47,100,22)
doc(0,0);lst(1024,0)
# 화이트보드
X,Y=0,600;reg("board",X,Y,1240,640);R("#FAFBFB",X,Y,1240,640);d.text((X+50,Y+28),"이번 주 작업",font=f(54),fill="#26304A")
for i,t in enumerate("월화수목금"): d.text((X+140+i*230,Y+125),t,font=f(38),fill="#26304A")
for i in range(6): d.line((X+45+i*230,Y+120,X+45+i*230,Y+610),fill="#5A6580",width=4)
for y in (120,185,327,469,610): d.line((X+45,Y+y,X+1195,Y+y),fill="#5A6580",width=4)
for x,y,c in [(0,0,"#FFE27A"),(1,0,"#A9D4FF"),(1,1,"#FFC2D2"),(2,1,"#FFE27A"),(3,0,"#B9E8C6"),(3,2,"#A9D4FF"),(4,1,"#FFE27A"),(0,2,"#FFC2D2")]:
    R(c,X+78+x*230,Y+203+y*142,162,108)
    for k in range(3): R("#6B7488",X+94+x*230,Y+225+y*142+k*25,125-k*28,6)
# 시계
X,Y=1260,600;reg("clock",X,Y,380,380);R("#FBFBFA",X,Y,380,380)
import math
c=(X+190,Y+190)
for i in range(60):
    a=i*math.pi/30;r0=150 if i%5==0 else 164;d.line((c[0]+r0*math.sin(a),c[1]-r0*math.cos(a),c[0]+174*math.sin(a),c[1]-174*math.cos(a)),fill="#2A3040",width=8 if i%5==0 else 3)
for a,l,w in ((-1.05,95,14),(1.05,140,9)): d.line((c[0]-20*math.sin(a),c[1]+20*math.cos(a),c[0]+l*math.sin(a),c[1]-l*math.cos(a)),fill="#1C2230",width=w)
d.ellipse((c[0]-12,c[1]-12,c[0]+12,c[1]+12),fill="#D92B20")
# 출력기 화면
X,Y=1660,600;reg("panel",X,Y,360,230);R("#101A33",X,Y,360,230);R("#2C62F0",X+18,Y+18,324,40)
for i in range(6): R("#3CC07A" if i==5 else "#DCE4F6",X+18+i%3*110,Y+76+i//3*70,100,56)
# 포스터 두 장
X,Y=0,1260;reg("p1",X,Y,540,760);R("#F3F0E9",X,Y,540,760)
for i,k in enumerate(["#00AEEF","#EC008C","#FFE600","#1A1A1A"]): d.ellipse((X+60+i*62,Y+190+i*95,X+320+i*62,Y+450+i*95),fill=k)
d.text((X+44,Y+44),"잉크가 종이를",font=f(44),fill="#15203B");d.text((X+44,Y+98),"만나는 순간",font=f(44),fill="#15203B")
X=560;reg("p2",X,Y,540,760);R("#1E4BD2",X,Y,540,760)
for i in range(8): R("#fff",X,Y+260+i*58,540,6+i*5)
d.text((X+44,Y+44),"A4 · B5 · A5",font=f(48),fill="#fff");d.text((X+44,Y+120),"DAIN PRINT",font=f(34),fill="#fff")
# 종이 색 견본
X=1120;reg("chart",X,Y,540,380);R("#fff",X,Y,540,380)
for r in range(5):
    for q in range(8):
        k=q/7
        col=[(1-k,1-k*.25,1),(1,1-k,1-k*.35),(1,1-k*.08,1-k),(1-k,)*3,(1-k*.6,1-k*.2,1-k*.7)][r];R("#%02x%02x%02x"%tuple(int(255*v) for v in col),X+24+q*62,Y+24+r*68,56,60)
# 탁상 달력
X=1680;reg("cal",X,Y,340,260);R("#fff",X,Y,340,260);R("#1E4BD2",X,Y,340,50);d.text((X+18,Y+6),"1월",font=f(28),fill="#fff")
for i in range(31): R("#D9524A" if (i+5)%7==0 else "#7E879B",X+26+(i+5)%7*43,Y+70+(i+5)//7*31,18,14)
X,Y=1120,1660;reg("label",X,Y,400,120);R("#fff",X,Y,400,120);d.text((X+30,Y+28),"A4 80g",font=f(48),fill="#26304A")
im.save("art.png");import json;json.dump(UV,open("art.json","w"))
