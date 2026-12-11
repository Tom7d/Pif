#!/usr/bin/env python3
"""Gera o APK novo do Pif da Mesa a partir do APK 1.7.7.

1. Troca o index.html (com a animação de abrir e embaralhar os baralhos).
2. Sobe a versão (versionName 1.7.7 -> a nova, versionCode 15 -> o novo).
3. Monta o zip alinhado (arquivos guardados sem compressão começam em múltiplo de 4).
4. Assina com o esquema v2 (o app pede Android 8+, então o v1 não é necessário).

Uso: build_apk.py ORIGINAL.apk index.html chave.pem cert.der SAIDA.apk [VERSAO] [CODIGO]
"""
import hashlib, io, struct, sys, zipfile
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from cryptography import x509

orig, html_path, key_path, cert_path, out = sys.argv[1:6]
NOVA_VERSAO = sys.argv[6] if len(sys.argv) > 6 else '1.7.8'   # mesmo tamanho de '1.7.7'
NOVO_CODIGO = int(sys.argv[7]) if len(sys.argv) > 7 else 16

# ---------- 1-2. conteúdo novo ----------
zin = zipfile.ZipFile(orig)
entradas = []
for info in zin.infolist():
    if info.filename.startswith('META-INF/'):
        continue  # assinatura antiga sai
    data = zin.read(info)
    if info.filename == 'assets/www/index.html':
        data = open(html_path, 'rb').read()
    if info.filename == 'AndroidManifest.xml':
        assert len(NOVA_VERSAO) == 5
        a, b = '1.7.7'.encode('utf-16-le'), NOVA_VERSAO.encode('utf-16-le')
        assert data.count(a) == 1
        data = data.replace(a, b)
        vc_old, vc_new = bytes([8, 0, 0, 0x10, 15, 0, 0, 0]), bytes([8, 0, 0, 0x10, NOVO_CODIGO, 0, 0, 0])
        assert data.count(vc_old) == 1
        data = data.replace(vc_old, vc_new)
    entradas.append((info.filename, info.compress_type, data))

# ---------- 3. zip alinhado ----------
buf = io.BytesIO()
zout = zipfile.ZipFile(buf, 'w')
for nome, tipo, data in entradas:
    zi = zipfile.ZipInfo(nome, date_time=(2026, 12, 11, 12, 0, 0))
    zi.compress_type = tipo
    zi.external_attr = 0o644 << 16
    if tipo == zipfile.ZIP_STORED:
        inicio = buf.tell() + 30 + len(nome.encode())
        pad = (-inicio) % 4
        zi.extra = b'\0' * pad
    zout.writestr(zi, data)
zout.close()
z = buf.getvalue()

# acha EOCD e diretório central
eocd = z.rfind(b'PK\x05\x06')
cd_size, cd_off = struct.unpack('<II', z[eocd + 12:eocd + 20])
sec1, sec3, sec4 = z[:cd_off], z[cd_off:cd_off + cd_size], bytearray(z[eocd:])

# ---------- 4. assinatura v2 ----------
def chunked_sha256(*partes):
    digs = []
    for p in partes:
        for i in range(0, len(p), 1 << 20):
            c = p[i:i + (1 << 20)]
            digs.append(hashlib.sha256(b'\xa5' + struct.pack('<I', len(c)) + c).digest())
    return hashlib.sha256(b'\x5a' + struct.pack('<I', len(digs)) + b''.join(digs)).digest()

def lp(b):  # prefixo de tamanho u32
    return struct.pack('<I', len(b)) + b

ALG = 0x0103  # RSASSA-PKCS1-v1_5 + SHA-256
digest = chunked_sha256(sec1, sec3, bytes(sec4))  # sec4 ainda aponta pro CD em cd_off (= início do bloco)

key = serialization.load_pem_private_key(open(key_path, 'rb').read(), None)
cert = open(cert_path, 'rb').read()
pub = x509.load_der_x509_certificate(cert).public_key().public_bytes(
    serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)

signed_data = lp(lp(struct.pack('<I', ALG) + lp(digest))) + lp(lp(cert)) + lp(b'')
sig = key.sign(signed_data, padding.PKCS1v15(), hashes.SHA256())
signer = lp(signed_data) + lp(lp(struct.pack('<I', ALG) + lp(sig))) + lp(pub)
v2 = lp(lp(signer))

par = struct.pack('<Q', len(v2) + 4) + struct.pack('<I', 0x7109871a) + v2
tam = len(par) + 8 + 16
bloco = struct.pack('<Q', tam) + par + struct.pack('<Q', tam) + b'APK Sig Block 42'

novo_cd_off = cd_off + len(bloco)
sec4[16:20] = struct.pack('<I', novo_cd_off)
open(out, 'wb').write(sec1 + bloco + sec3 + bytes(sec4))
print('ok', out, len(sec1 + bloco + sec3 + sec4), 'bytes')
