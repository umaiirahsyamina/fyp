import sys,time,torch,soundfile as sf,os
from qwen_tts import Qwen3TTSModel as M
from cast import V
torch.set_num_threads(4);m=M.from_pretrained('vd',dtype=torch.bfloat16,device_map='cpu',attn_implementation='sdpa');os.makedirs('ref',exist_ok=True)
names,seed=sys.argv[1].split(','),int(sys.argv[2]);torch.manual_seed(seed)
t=time.time();w,sr=m.generate_voice_design(text=[V[n][1] for n in names],instruct=[V[n][0] for n in names],language=['English']*len(names),max_new_tokens=400)
for n,a in zip(names,w):sf.write(f'ref/{n}_{seed}.wav',a,sr);print(n,seed,round(len(a)/sr,1),'s')
print('took',round(time.time()-t))
