# Trims, adds the phone, radio or loudspeaker sound, evens out the loudness, and saves the .mp3 files.
import sys,os,subprocess
from script import T,W
PICK={'COU_04':4,'COU_06':3,'DAN_06':3,'DAN_04':2,'PA_FAILED':2,'PA_LIFTED':2,'PA_TWO_MINUTES':2,'SEC_RANSOM_ASK':2,'SEC_RANSOM_THANKS':2}
trim='silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.06,areverse,silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.12,afade=t=in:d=0.05,areverse,'
FX={'':'highpass=f=70,acompressor=threshold=-18dB:ratio=2:attack=12:release=180',
'phone':'highpass=f=280,lowpass=f=3500,acompressor=threshold=-22dB:ratio=3',
'pa':'highpass=f=220,lowpass=f=5000,acompressor=threshold=-22dB:ratio=3,aecho=0.85:0.5:60|125:0.22|0.12',
'radio':'highpass=f=380,lowpass=f=3100,acompressor=threshold=-24dB:ratio=5'}
out=sys.argv[1];os.makedirs(out,exist_ok=True)
for i in sorted(T):
    if len(sys.argv)>2 and i not in sys.argv[2:]:continue
    fx=W[i.split('_')[0]][1]
    if i in('AIN_04','AIN_05','AIN_06','SEC_RANSOM_ASK','SEC_RANSOM_THANKS'):fx='phone'  # her voicemail
    f=f'take/{i}_{PICK.get(i,1)}.wav';a=trim+FX[fx]
    # The loudness is measured first and then set with one fixed gain, so that the acting keeps its louds and softs.
    r=subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af',a+',apad=pad_dur=3,ebur128','-f','null','-'],capture_output=True,text=True).stderr
    g=-17-float(r.rsplit('I:',1)[1].split()[0])
    subprocess.run(['ffmpeg','-v','error','-y','-i',f,'-af',f'{a},volume={g:.1f}dB,alimiter=limit=0.84:level=0','-ar','44100','-ac','1','-b:a','96k',f'{out}/{i}.mp3'],check=True)
