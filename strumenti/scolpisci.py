import numpy as np, json, base64, struct
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates
import scipy.sparse as sp
F={k:np.array(v,float) for k,v in json.load(open('riposo.json'))['f'].items()}
def rz(a):c,s=np.cos(np.radians(a)),np.sin(np.radians(a));return np.array([[c,-s,0],[s,c,0],[0,0,1]])
def rx(a):c,s=np.cos(np.radians(a)),np.sin(np.radians(a));return np.array([[1,0,0],[0,c,-s],[0,s,c]])
class P: # primitiva: ellissoide o capsula conica, nel sistema dell'osso
    def __init__(s,bone,kind,c,r,rot=None,k=.018,mus=None):s.b,s.t,s.c,s.r,s.k,s.m=bone,kind,np.array(c,float),r,k,mus;s.R=np.eye(3) if rot is None else rot
    def frame(s):return F.get(s.b,np.eye(4))
    def box(s):
        M=s.frame()
        if s.t=='e':
            A=M[:3,:3]@s.R*np.array(s.r);h=np.sqrt((A**2).sum(1));c=M[:3,:3]@s.c+M[:3,3];return c-h,c+h
        a,b=[M[:3,:3]@np.array(q)+M[:3,3] for q in (s.c[:3],s.c[3:])];m=max(s.r);return np.minimum(a,b)-m,np.maximum(a,b)+m
    def d(s,X):
        M=s.frame();p=(X-M[:3,3])@M[:3,:3]
        if s.t=='e':
            q=(p-s.c)@s.R;r=np.array(s.r);k0=np.linalg.norm(q/r,axis=-1);k1=np.linalg.norm(q/r**2,axis=-1);return np.where(k0<1e-6,-min(s.r),k0*(k0-1)/np.maximum(k1,1e-9))
        a,b=s.c[:3],s.c[3:];ab=b-a;t=np.clip(((p-a)@ab)/(ab@ab),0,1);return np.linalg.norm(p-a-t[...,None]*ab,axis=-1)-(s.r[0]+(s.r[1]-s.r[0])*t)
B=[]
def e(b,c,r,m=None,k=.018,z=0,x=0):B.append(P(b,'e',c,r,rz(z)@rx(x),k,m))
def cap(b,a,c,r1,r2,m=None,k=.02):B.append(P(b,'c',list(a)+list(c),(r1,r2),None,k,m))
def both(f):
    for s,o in (('l',1),('r',-1)):f(s,o)
# torace
e('chest',(0,.1,-.006),(.14,.2,.094),k=.03);e('chest',(0,.205,-.012),(.158,.08,.07),k=.03)
def tor(s,o):
    e('chest',(.074*o,.178,.06),(.084,.056,.036),'petto',.014,12*o);e('chest',(.066*o,.146,.064),(.07,.036,.033),'petto',.014,16*o)
    e('chest',(.108*o,.075,-.036),(.05,.165,.056),'dorsali',.02,-13*o);e('chest',(.128*o,.165,-.05),(.048,.066,.036),'dorsali',.018,-20*o)
    e('chest',(.066*o,.272,-.02),(.088,.032,.036),'trapezio',.022,-25*o);e('chest',(.036*o,.175,-.076),(.043,.115,.026),'trapezio',.014,-6*o)
    e('chest',(.098*o,.2,-.07),(.05,.045,.026),'trapezio',.014,18*o)
    cap('chest',(.02*o,.268,.04),(.165*o,.268,.008),.011,.012,k=.014)
    e('chest',(.031*o,.0,.083),(.03,.03,.02),'addome',.01);e('chest',(.028*o,.052,.082),(.027,.028,.018),'addome',.012);e('chest',(.1*o,.03,.03),(.032,.07,.045),'obliqui',.02,-10*o)
    cap('chest',(.028*o,.272,.03),(.05*o,.375,-.005),.011,.013,k=.016)
both(tor)
cap('chest',(0,.25,-.016),(0,.42,.004),.054,.05,k=.03)
# addome
e('abd',(0,0,0),(.126,.18,.084),k=.03)
def ad(s,o):
    for i,(y,w) in enumerate(((.098,.031),(.045,.032),(-.008,.031),(-.07,.028))):e('abd',(.031*o,y,.064+(.004 if i in(1,2) else 0)),(w,.027 if i<3 else .038,.021),'addome',.009)
    e('abd',(.09*o,0,.008),(.041,.145,.064),'obliqui',.018,3*o);e('abd',(.034*o,-.01,-.06),(.029,.15,.026),'lombari',.013)
both(ad)
e('pelvis',(0,.012,0),(.131,.115,.09),k=.035)
def bac(s,o):e('pelvis',(.068*o,-.035,-.052),(.074,.09,.068),'glutei',.02)
both(bac)
def bra(s,o):
    b='ua'+s;cap(b,(0,0,0),(0,-.29,0),.044,.034,k=.03)
    e(b,(.004*o,-.028,.026),(.04,.082,.035),'spalle',.012,4*o);e(b,(.024*o,-.032,0),(.037,.086,.038),'spalle',.012,5*o);e(b,(0,-.028,-.026),(.04,.078,.034),'spalle',.012)
    e(b,(-.004*o,-.168,.021),(.033,.086,.031),'bicipiti',.012);e(b,(-.014*o,-.135,-.022),(.028,.1,.03),'tricipiti',.011);e(b,(.02*o,-.135,-.015),(.025,.088,.029),'tricipiti',.011)
    e(b,(0,-.288,-.012),(.03,.028,.028),k=.02)
    b='fa'+s;cap(b,(0,0,0),(0,-.27,0),.034,.023,k=.03)
    e(b,(.016*o,-.062,.008),(.026,.09,.028),'avambracci',.013);e(b,(-.015*o,-.078,0),(.026,.088,.028),'avambracci',.013);e(b,(.004*o,-.085,-.016),(.024,.088,.02),'avambracci',.012)
both(bra)
def gam(s,o):
    b='th'+s;cap(b,(0,-.01,0),(0,-.43,0),.076,.043,k=.035)
    e(b,(.036*o,-.21,.01),(.041,.17,.05),'quadricipiti',.013,3*o);e(b,(.004*o,-.2,.036),(.036,.17,.038),'quadricipiti',.011);e(b,(-.03*o,-.325,.022),(.028,.066,.031),'quadricipiti',.012,-6*o)
    e(b,(.022*o,-.235,-.034),(.032,.155,.034),'femorali',.011);e(b,(-.024*o,-.235,-.034),(.031,.155,.034),'femorali',.011);e(b,(-.036*o,-.13,-.006),(.042,.125,.048),'adduttori',.02)
    e(b,(0,-.424,.03),(.027,.033,.02),k=.018)
    b='sh'+s;cap(b,(0,0,0),(0,-.43,0),.042,.028,k=.03)
    e(b,(-.019*o,-.128,-.024),(.03,.09,.033),'polpacci',.01);e(b,(.019*o,-.115,-.024),(.028,.08,.031),'polpacci',.01);e(b,(0,-.215,-.012),(.034,.11,.026),'polpacci',.018);e(b,(.012*o,-.15,.017),(.021,.13,.02),k=.016)
both(gam)
def field(prims,lo,hi,h,kmul=1,pad=0):
    n=np.ceil((hi-lo)/h).astype(int)+1;ax=[lo[i]+h*np.arange(n[i]) for i in range(3)];D=np.full(n,.06,np.float32)
    for p in prims:
        a,b=p.box();m=.07+pad;i0=np.maximum(0,((a-m-lo)/h).astype(int));i1=np.minimum(n,((b+m-lo)/h).astype(int)+2);sl=tuple(slice(u,v) for u,v in zip(i0,i1))
        X=np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)],indexing='ij'),-1);d=p.d(X);k=p.k*kmul;c=D[sl];t=np.clip(.5+.5*(c-d)/k,0,1);D[sl]=c*(1-t)+d*t-k*t*(1-t)
    return D,lo
def mesh(D,lo,h):
    v,f,_,_=marching_cubes(D,0,spacing=(h,)*3);g=np.stack(np.gradient(D),-1);n=np.stack([map_coordinates(g[...,i],(v/h).T,order=1) for i in range(3)],-1);n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9
    V=v+lo;a,b,c=V[f[:,0]],V[f[:,1]],V[f[:,2]]
    if (np.einsum('ij,ij->i',np.cross(b-a,c-a),n[f[:,0]]).mean())<0:f=f[:,::-1]
    # una sola componente
    G=sp.coo_matrix((np.ones(len(f)*2),(np.r_[f[:,0],f[:,1]],np.r_[f[:,1],f[:,2]])),shape=(len(v),)*2);_,lab=sp.csgraph.connected_components(G,False);big=np.bincount(lab).argmax();keep=lab==big;ix=np.cumsum(keep)-1;f=ix[f[keep[f[:,0]]]];return V[keep],n[keep],f
BONE=['pelvis','abd','chest','head','dll','ual','fal','dlr','uar','far','hpl','thl','shl','hpr','thr','shr']
def weights(V,f,sig=.017,it=14):
    parts=['pelvis','abd','chest','ual','fal','uar','far','thl','shl','thr','shr'];S=[]
    for b in parts:
        D=np.full(len(V),9.)
        for p in B:
            if p.b==b and not(b=='chest' and p.t=='c' and p.c[4]>.35):D=np.minimum(D,p.d(V))
        S.append(D)
    S=np.array(S).T;W=np.zeros((len(V),16));w=np.exp(-(S-S.min(1,keepdims=True))/sig)
    for i,b in enumerate(parts):W[:,BONE.index(b)]=w[:,i]
    # ossa ausiliarie di spalla e anca: assorbono la torsione
    def loc(b):M=F[b];return (V-M[:3,3])@M[:3,:3]
    st=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
    for u,d in(('ual','dll'),('uar','dlr')):
        t=st(.05,.2,-loc(u)[:,1]);i,j=BONE.index(u),BONE.index(d);W[:,j]=W[:,i]*(1-t);W[:,i]*=t
    for u,d in(('thl','hpl'),('thr','hpr')):
        t=st(.06,.26,-loc(u)[:,1]);i,j=BONE.index(u),BONE.index(d);W[:,j]=W[:,i]*(1-t);W[:,i]*=t
    y=loc('chest');t=st(.3,.4,y[:,1])*(np.abs(y[:,0])<.09)*(np.abs(y[:,2])<.1);W=W*(1-t[:,None]);W[:,3]=t
    W/=W.sum(1,keepdims=True);n=len(V);r=np.r_[f[:,0],f[:,1],f[:,2],f[:,1],f[:,2],f[:,0]];c=np.r_[f[:,1],f[:,2],f[:,0],f[:,0],f[:,1],f[:,2]];A=sp.coo_matrix((np.ones(len(r)),(r,c)),shape=(n,n)).tocsr();A=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    for _ in range(it):W=.5*W+.5*(A@W)
    I=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,I,1);w/=w.sum(1,keepdims=True);q=np.round(w*255).astype(int);q[:,0]+=255-q.sum(1);return I.astype(np.uint8),q.astype(np.uint8)
def muscles(V):
    N=['petto','dorsali','trapezio','spalle','bicipiti','tricipiti','avambracci','addome','obliqui','lombari','glutei','quadricipiti','femorali','polpacci','adduttori'];D=np.full((len(V),15),9.);O=np.full(len(V),9.)
    for p in B:
        d=p.d(V)
        if p.m:i=N.index(p.m);D[:,i]=np.minimum(D[:,i],d)
        else:O=np.minimum(O,d+.013)
    best=np.minimum(D.min(1),O);w=np.clip(1-(D-best[:,None])/.009,0,1);w*=np.clip(1-(D-.006)/.01,0,1);I=np.argsort(-w,1)[:,:1];return np.round(w*255).astype(np.uint8)
def pack(V,n,f,W=None,M=None,lo=None,sc=None):
    lo=V.min(0);sc=(V.max(0)-lo).max();q=np.round((V-lo)/sc*65535).astype('<u2');o={'n':len(V),'t':len(f),'lo':[round(float(x),6) for x in lo],'s':float(sc)}
    b64=lambda a:base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
    o['p']=b64(q);o['m']=b64(np.round(n*127).astype(np.int8));assert len(V)<65536,len(V);o['i']=b64(f.astype('<u2'))
    if W:o['w']=b64(np.concatenate(W,1))
    if M is not None: # muscoli: 2 indici e 2 pesi
        I=np.argsort(-M.astype(int),1)[:,:2];o['u']=b64(np.concatenate([I,np.take_along_axis(M,I,1)],1).astype(np.uint8))
    return o
out={}
lo=np.min([p.box()[0] for p in B],0)-.03;hi=np.max([p.box()[1] for p in B],0)+.03
for nm,h in(('body',.0085),('bodyLo',.015)):
    D,l=field(B,lo,hi,h);V,n,f=mesh(D,l,h);out[nm]=pack(V,n,f,weights(V,f,it=14 if h<.01 else 7),muscles(V));print(nm,len(V),len(f))
# pantaloncini: guscio attorno a bacino e cosce
SB=[P(p.b,p.t,p.c,p.r,p.R,p.k,p.m) for p in B if p.b in('pelvis','abd','thl','thr') ]
for nm,h in(('short',.0085),('shortLo',.015)):
    l2=np.array([-.34,.62,-.2]);h2=np.array([.34,1.16,.42]);D,l=field(SB,l2,h2,h,1.9);D=D-.0085
    n_=D.shape;X=np.stack(np.meshgrid(*[l[i]+h*np.arange(n_[i]) for i in range(3)],indexing='ij'),-1)
    cut=(X-F['pelvis'][:3,3])@F['pelvis'][:3,:3];c1=cut[...,1]-.07
    cs=[]
    for b in('thl','thr'):M=F[b];y=(X-M[:3,3])@M[:3,:3];cs.append(np.where((X[...,0]>0)==(b=='thl'),-(y[...,1]+.185),-9))
    c2=np.maximum(cs[0],cs[1]);r=.006
    def smax(a,b,k):t=np.clip(.5-.5*(a-b)/k,0,1);return a*(1-t)+b*t+k*t*(1-t)
    D=smax(smax(D,c1,r),c2,r).astype(np.float32);V,n,f=mesh(D,l,h);M=np.zeros((len(V),15));M[:,10]=np.clip(1-(np.minimum(*[p.d(V) for p in B if p.m=='glutei'])-.009)/.014,0,1)*255;out[nm]=pack(V,n,f,weights(V,f,it=14 if h<.01 else 7),M);print(nm,len(V),len(f))
# parti rigide: testa, capelli, mani, scarpe (coordinate locali)
def rigid(nm,fn,h):
    global B;keep=B;B=[];fn();pr=B;B=keep;lo=np.min([p.box()[0] for p in pr],0)-.02;hi=np.max([p.box()[1] for p in pr],0)+.02;return pr,lo,hi,h
def bake(nm,fn,h,post=None):
    pr,lo,hi,h=rigid(nm,fn,h);D,l=field(pr,lo,hi,h)
    if post is not None:
        n_=D.shape;X=np.stack(np.meshgrid(*[l[i]+h*np.arange(n_[i]) for i in range(3)],indexing='ij'),-1);D=post(D,X).astype(np.float32)
    V,n,f=mesh(D,l,h);out[nm]=pack(V,n,f);print(nm,len(V),len(f))
F['_']=np.eye(4)
def testa():
    e('_',(0,.128,-.006),(.075,.09,.093),k=.02);e('_',(0,.08,.026),(.057,.08,.064),k=.02);e('_',(0,.036,.034),(.046,.03,.05),k=.02);e('_',(0,.017,.068),(.02,.013,.014),k=.014)
    cap('_',(0,.106,.09),(0,.078,.103),.0065,.0095,k=.01);e('_',(0,.075,.104),(.0125,.008,.009),k=.006)
    for o in(1,-1):
        cap('_',(.012*o,.113,.09),(.046*o,.114,.07),.0075,.007,k=.012);e('_',(.04*o,.08,.064),(.02,.014,.018),k=.016);e('_',(.076*o,.09,-.008),(.007,.03,.018),k=.006,x=-10);e('_',(.081*o,.092,-.012),(.0045,.022,.013),k=.004)
        cap('_',(.022*o,.02,.06),(.056*o,.05,.004),.012,.013,k=.016)
    e('_',(0,.0515,.0875),(.019,.0052,.008),k=.005);e('_',(0,.0425,.0865),(.017,.006,.008),k=.005)
def orb(D,X):
    for o in(1,-1):
        d=np.linalg.norm((X-np.array([.027*o,.1,.094]))/np.array([.018,.0105,.018]),axis=-1)-1;d*=.0105;k=.008;t=np.clip(.5-.5*(D+d)/k,0,1);D=D*(1-t)+(-d)*t+k*t*(1-t)
    return D
bake('head',testa,.005,orb)
def cap_():
    e('_',(0,.136,-.012),(.081,.088,.095),k=.02);e('_',(0,.186,.034),(.056,.032,.056),k=.02);e('_',(0,.2,.0),(.062,.03,.07),k=.02);e('_',(0,.095,-.055),(.066,.06,.05),k=.02)
    for i in range(7):e('_',(-.045+.015*i,.203+.002*np.cos(i),.05+.004*np.sin(i*2)),(.012,.013,.04),k=.01,x=-22)
def hair(D,X):
    x,y,z=X[...,0],X[...,1],X[...,2];lim=np.where(z>.03,.158-np.clip((z-.03)*.0,0,1)-.15*np.clip(np.abs(x)-.045,0,1),.158-np.clip((.03-z)/.085,0,1)*.106);lim=np.minimum(lim,np.where((np.abs(x)>.05)&(z<.045)&(z>.02),.105,9));return np.maximum(D,(lim-y)*.8)
bake('hair',cap_,.0062,hair)
def aperta(o):
    def f():
        e('_',(0,-.045,0),(.039,.05,.0145),k=.012);e('_',(-.0*o,-.02,.003),(.028,.03,.016),k=.012);e('_',(-.022*o,-.035,.007),(.017,.028,.012),k=.01);cap('_',(0,.02,0),(0,-.01,0),.022,.024,k=.012)
        for i in range(4):
            x=(.029-.0193*i)*o*-1;L=[.066,.076,.071,.056][i];cap('_',(x,-.082,0),(x*1.1,-.082-L*.52,.003),.0088,.0082,k=.005);cap('_',(x*1.1,-.082-L*.52,.003),(x*1.14,-.082-L,.0075),.0082,.0068,k=.003)
        cap('_',(-.03*o,-.03,.006),(-.052*o,-.062,.013),.0115,.0098,k=.007);cap('_',(-.052*o,-.062,.013),(-.058*o,-.089,.015),.0095,.0078,k=.003)
    return f
def pugno(o):
    def f():
        e('_',(0,-.034,-.013),(.04,.04,.016),k=.012);cap('_',(0,.02,0),(0,-.012,-.006),.022,.024,k=.012);cap('_',(-.03,-.062,-.024),(.03,-.062,-.024),.011,.011,k=.008)
        for i in range(4):
            x=(.0295-.0197*i);pts=[(x,-.07+.027*np.cos(a),.027*np.sin(a)) for a in np.radians([-120,-160,-200,-240,-285,-325,-350])]
            pts=[(x,-.07-.0275*np.sin(np.radians(a)),-.0275*np.cos(np.radians(a))) for a in(20,60,100,140,180,215)]
            for a,b in zip(pts,pts[1:]):cap('_',a,b,.0102,.0098,k=.0025)
        t=[(-.036*o,-.03,-.004),(-.036*o,-.034,.02),(-.018*o,-.046,.036),(.004*o,-.054,.04)]
        for a,b in zip(t,t[1:]):cap('_',a,b,.0112,.0102,k=.005)
    return f
bake('openl',aperta(1),.0046);bake('openr',aperta(-1),.0046);bake('fistl',pugno(1),.0046);bake('fistr',pugno(-1),.0046)
def scarpa():
    e('_',(0,-.034,.04),(.039,.034,.1),k=.02);e('_',(0,-.048,.11),(.041,.023,.066),k=.02);e('_',(0,-.025,-.032),(.035,.046,.038),k=.02);cap('_',(0,-.02,-.008),(0,.018,-.004),.036,.0365,k=.02);cap('_',(0,-.002,.03),(0,-.026,.1),.017,.014,k=.016)
bake('shoe',scarpa,.0062,lambda D,X:np.maximum(D,np.maximum(-.064-X[...,1],X[...,1]-.034)))
def suola():
    for z,w in((-.052,.031),(-.02,.036),(.03,.036),(.08,.042),(.12,.044),(.15,.038)):e('_',(0,-.066,z),(w,.03,.045),k=.02)
bake('sole',suola,.006,lambda D,X:np.maximum(D-.003,np.abs(X[...,1]+.069-.012*np.clip((X[...,2]-.11)/.08,0,1)**2)-.0105))
s='/* Corpo scolpito: generato da scolpisci.py. Non modificare a mano. */\nconst CORPO='+json.dumps(out,separators=(',',':'))+';\n';open('/home/claude/app/corpo.js','w').write(s);print(len(s)//1024,'KB')
