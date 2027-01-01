import subprocess, imageio_ffmpeg, struct
from pathlib import Path

output = Path(__file__).resolve().parents[2] / '.cache' / 'hdr-glints'
output.mkdir(parents=True, exist_ok=True)
plate = output / 'plate.mp4'
temp = output / 'plate-temp.mp4'
ff=imageio_ffmpeg.get_ffmpeg_exe()
def pq(n):
    x=(n/10000)**(2610/16384)
    return round(64+876*((3424+2413*32*x)/(4096+2392*32*x))**(2523/32))
frame=struct.pack('<H',pq(800))*(160*90)+struct.pack('<H',512)*(160*90//2)
params='pools=1:frame-threads=1:log-level=error:hdr10=1:repeat-headers=0:colorprim=9:transfer=16:colormatrix=9:range=limited:master-display=G(8500,39850)B(6550,2300)R(35400,14600)WP(15635,16450)L(10000000,1):max-cll=800,800'
color=['-tag:v','hvc1','-color_range','tv','-color_primaries','bt2020','-color_trc','smpte2084','-colorspace','bt2020nc']
subprocess.run([ff,'-y','-v','error','-f','rawvideo','-pix_fmt','yuv420p10le','-s','160x90','-framerate','2','-i','pipe:0','-c:v','libx265','-preset','fast','-crf','10','-pix_fmt','yuv420p10le','-x265-params',params,*color,temp],input=frame*12,check=True)
subprocess.run([ff,'-y','-v','error','-i',temp,'-c','copy',*color,'-movflags','+faststart+write_colr',plate],check=True)
temp.unlink()
assert b'colrnclx\x00\x09\x00\x10\x00\x09\x00' in plate.read_bytes()
out=subprocess.check_output([ff,'-v','error','-i',plate,'-frames:v','1','-f','rawvideo','-pix_fmt','yuv420p10le','-'])
assert out==frame
print('Verified uniform 800-nit PQ source, luma code',pq(800))
