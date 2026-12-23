import numpy as np,scipy.sparse as sp
def lisci(W,f,n,it,k=.5):
    e=np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]]);A_=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)).tocsr();A_.data[:]=1;d=np.maximum(np.asarray(A_.sum(1)).ravel(),1);A_=sp.diags(1/d)@A_
    for _ in range(it):W=W*(1-k)+(A_@W)*k
    return W
