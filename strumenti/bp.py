import numpy as np,trimesh,pickle,os,sys
import fast_simplification as fs
P='/home/claude/ana/bp/';ST=P+'assets/BodyParts3D_data/stl/'
def leggi():
    c='/tmp/bp.pkl'
    if os.path.exists(c):return pickle.load(open(c,'rb'))
    O=[]
    for l in open(P+'scelti.txt'):
        g,n,i=l.rstrip('\n').split('\t');m=trimesh.load(ST+i+'.stl',process=False);v,ix=np.unique(np.round(np.asarray(m.vertices),4),axis=0,return_inverse=True);f=ix.reshape(-1)[np.asarray(m.faces)].reshape(-1,3);f=f[(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,0]!=f[:,2])]
        lim=60000
        if len(f)>lim:v,f=fs.simplify(v.astype('f4'),f.astype('i4'),target_count=lim)
        O.append((g,n,np.asarray(v,float),np.asarray(f)))
    pickle.dump(O,open(c,'wb'));return O
if __name__=='__main__':
    O=leggi();D={n:(v,f) for g,n,v,f in O}
    for n in('left femur','left tibia','left humerus','left ulna','left radius','left clavicle','left scapula','left hip bone','sacrum','left calcaneus','axis','left pectoralis minor','left rectus abdominis','sternocostal part of left pectoralis major'):
        v=D[n][0];print(n,len(D[n][1]),v.min(0).round(0),v.max(0).round(0))
    print(sum(len(f) for _,_,_,f in O))
