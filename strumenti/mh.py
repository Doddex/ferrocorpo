import numpy as np, json, os
D='/home/claude/ana/mh/makehuman/data/'
def carica(mix):
    V=[];UV=[];F=[];g=None;G={}
    for l in open(D+'3dobjs/base.obj'):
        a=l.split()
        if not a: continue
        if a[0]=='v':V.append([float(x) for x in a[1:4]])
        elif a[0]=='vt':UV.append([float(x) for x in a[1:3]])
        elif a[0]=='g':g=a[1]
        elif a[0]=='f':G.setdefault(g,[]).append([[int(y) if y else 0 for y in x.split('/')][:2] for x in a[1:]])
    V=np.array(V)
    for t,k in mix.items():
        p=D+'targets/'+t+'.target'
        for l in open(p):
            if l[0]=='#' or not l.strip():continue
            a=l.split();V[int(a[0])]+=k*np.array([float(x) for x in a[1:4]])
    return V,np.array(UV),G
MIX={'macrodetails/caucasian-male-young':1,'macrodetails/universal-male-young-maxmuscle-averageweight':.75,'macrodetails/universal-male-young-averagemuscle-averageweight':.25,'macrodetails/proportions/male-young-maxmuscle-averageweight-idealproportions':.8}
def giunti(V):
    r=json.load(open(D+'rigs/default.mhskel'));J={k:V[v].mean(0) for k,v in r['joints'].items()}
    return {b:(J[x['head']],J[x['tail']],x['parent']) for b,x in r['bones'].items()}
def pesi():return json.load(open(D+'rigs/default_weights.mhw'))['weights']
