"""Create a synthetic, reproducible three-player example with no server data."""
import json
from pathlib import Path

def pose(t,x,z,yaw,hp=2000,item='iron_sword',flags=0,y=0,cut=False):
    return dict(t=t,pos=[round(x*1000),round(y*1000),round(z*1000)],yaw=yaw*10,pitch=0,
                hp=hp,max=2000,item=item,flags=flags,cut=cut)

def through(*points):
    # Preserve stationary segments in longer gaps.
    result=[]
    for a,b in zip(points,points[1:]):
        result.append(a)
        for t in range(a['t']+10,b['t'],10):
            k=(t-a['t'])/(b['t']-a['t'])
            pos=[round(i+(j-i)*k) for i,j in zip(a['pos'],b['pos'])]
            result.append(dict(a,t=t,pos=pos,cut=False))
    return result+[points[-1]]

def action(t,actor,kind,**extra):
    return dict(t=t,actor=actor,kind=kind,**extra)

tracks=[
    through(pose(0,-4,1,-110,flags=2),pose(22,-1.3,0,-90),pose(40,-1.1,0,-78),
            pose(50,-1,0,-60,flags=4),pose(55,-1.3,0,-75,1575,y=.35),
            pose(62,-1.8,0,-75,1575),pose(82,-1.7,1.8,0,1575,'air'),
            pose(100,-1.4,1.8,0,1575,'potion'),pose(110,-1.4,1.8,-100,1975,'iron_sword'),
            pose(131,.5,.7,-135,1975),pose(146,1.7,-.5,-135,1975),pose(160,2,-1,-135,1975)),
    through(pose(0,4,-1,70,flags=2),pose(23,1,0,90),pose(29,1,0,90),
            pose(30,1,0,90,1300),pose(35,1.6,.2,100,1300,y=.5),pose(42,1.8,.5,100,1300),
            pose(51,.8,.3,95,1300),pose(68,1.7,.8,80,1300),pose(85,3.4,.2,60,1300,'oak_planks'),
            pose(111,3.4,.2,95,1300,'bow'),pose(124,3,-1,75,1300,'bow'),
            pose(132,3.6,-1.5,75,800,'bow'),pose(148,4,-2.3,50,0,'air')),
    through(pose(0,-2,4,164,2000,'potion'),pose(32,-.2,3.6,160,2000,'potion'),
            pose(63,-1.8,3.2,172,2000,'potion',1),pose(80,-1.6,3,179,2000,'potion'),
            pose(88,-1.5,3,179,2000,'air'),pose(111,-.1,3.8,-161,2000,'crossbow'),
            pose(140,1.1,2.9,-158,2000,'crossbow'),pose(160,2,2,-160,2000,'crossbow'))]
actions=[
    action(4,0,'selection'),action(23,0,'swing'),action(30,0,'hit',target=1,amount=700),
    action(43,1,'swing'),action(54,1,'hit',target=0,amount=425),
    action(70,2,'interact',target=0), action(83,2,'drop',detail='potion',amount=1),
    action(90,2,'hand_off',target=0,detail='potion',amount=1),action(95,1,'place',detail='oak_planks',at=[2000,0,-200]),
    action(102,0,'use',detail='potion'),action(110,0,'heal',amount=400),
    action(117,2,'swing'),action(132,2,'hit',target=1,amount=500,detail='projectile'),
    action(143,0,'swing'),action(148,0,'hit',target=1,amount=800),action(148,1,'defeat')]
out=dict(version=1,hz=20,duration=160,synthetic=True,tracks=tracks,actions=actions)
Path(__file__).with_name('encounter.json').write_text(json.dumps(out,separators=(',',':'))+'\n',encoding='utf8')
