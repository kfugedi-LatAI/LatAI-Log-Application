import struct
import zlib
from pathlib import Path

SIZE = 1024


def png_chunk(kind, data):
    return struct.pack('>I', len(data)) + kind + data + struct.pack('>I', zlib.crc32(kind + data) & 0xffffffff)


def is_l_pixel(x, y):
    return (x in range(260, 420) and y in range(230, 790)) or (x in range(260, 760) and y in range(630, 790))

pixels = bytearray()
for y in range(SIZE):
    row = bytearray()
    for x in range(SIZE):
        dx = x - 512
        dy = y - 512
        if dx * dx + dy * dy >= 458 * 458:
            color = (26, 36, 32)
        else:
            color = (26, 36, 32) if dx * dx + dy * dy >= 420 * 420 else (165, 220, 96)
        if dx * dx + dy * dy < 420 * 420:
            color = (165, 220, 96)
        else:
            color = (26, 36, 32)
        if is_l_pixel(x, y):
            color = (24, 32, 24)
        row.extend((*color, 255))
    pixels.append(0)
    pixels.extend(row)

png = b'\x89PNG\r\n\x1a\n'
png += png_chunk(b'IHDR', struct.pack('>IIBBBBB', SIZE, SIZE, 8, 6, 0, 0, 0))
png += png_chunk(b'IDAT', zlib.compress(bytes(pixels), 9))
png += png_chunk(b'IEND', b'')

output = Path(__file__).parent / 'Launch application.app' / 'Contents' / 'Resources' / 'AppIcon.png'
output.write_bytes(png)

iconset = Path('/tmp/LaunchApplication.iconset')
if iconset.exists():
    import shutil
    shutil.rmtree(iconset)
iconset.mkdir()
iconset.joinpath('icon_512x512@2x.png').write_bytes(png)
print(output)
