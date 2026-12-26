// Sanal dünya: 3D park və ev, avatarlar, baş üstündə yazı, səsli söhbət
import * as THREE from './three.module.min.js';

const SKIN = [0xf6d3b8, 0xe8b792, 0xc98f66, 0x8d5a3b];
const HAIR = [0x1b1410, 0x4a2c17, 0x8b5a2b, 0xd8b25a, 0x7a1f1f, 0x222831];
const CLOTH = [0x1f6feb, 0xc0392b, 0x1e8449, 0x8e44ad, 0xd4ac0d, 0x222831, 0xe7e9ee, 0xe91e63];
const SEATS = {
  park: [[-4.6, 1, Math.PI / 2], [-4.6, 2.2, Math.PI / 2], [4.6, 1, -Math.PI / 2], [4.6, 2.2, -Math.PI / 2]],
  home: [[-1.2, -3.2, 0], [0, -3.2, 0], [1.2, -3.2, 0], [-2.8, -0.6, Math.PI / 2], [2.8, -0.6, -Math.PI / 2]],
};
let S = null; // açıq səhnə

const mat = (color, rough = 0.75) => new THREE.MeshStandardMaterial({ color, roughness: rough });
function part(geo, color, x, y, z, parent) {
  const m = new THREE.Mesh(geo, mat(color));
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);
const ball = (r) => new THREE.SphereGeometry(r, 24, 18);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

// Kamuflyaj parça toxuması
function camo(kind) {
  const tones = kind === 1 ? ['#55633a', '#2f3b22', '#7a7a4c', '#3f3a24'] : ['#b59c70', '#8a7048', '#cdb98f', '#6d5a3c'];
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = tones[0]; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 110; i++) {
    x.fillStyle = tones[1 + (i % 3)];
    x.beginPath(); x.ellipse(Math.random() * 128, Math.random() * 128, 4 + Math.random() * 11, 3 + Math.random() * 6, Math.random() * 3, 0, 7); x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// İnsan fiquru: bud-diz, çiyin-dirsək oynaqları
function avatar(look) {
  const g = new THREE.Group();
  const skin = SKIN[look.skin % SKIN.length], hair = HAIR[look.hair % HAIR.length];
  const uniform = look.kit % 3; // 0: gündəlik, 1: yaşıl, 2: səhra döyüş forması
  const CAMO = 0x010203; // sonra kamuflyaj toxuması ilə əvəz olunur
  const top = uniform ? CAMO : CLOTH[look.top % CLOTH.length], legs = uniform ? CAMO : CLOTH[look.legs % CLOTH.length];
  const girl = look.g % 2 === 1;
  const skirt = girl && !(look.kit % 3);
  const body = new THREE.Group();
  g.add(body);
  const lathe = (pts, color, y, parent, flat) => {
    const m = part(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), 24), color, 0, y, 0, parent);
    m.scale.z = flat;
    return m;
  };
  // gövdə: bel, sinə, çiyin
  lathe(girl ? [[0.001, 0], [0.17, 0.01], [0.135, 0.17], [0.19, 0.38], [0.2, 0.47], [0.085, 0.58], [0.001, 0.59]]
    : [[0.001, 0], [0.175, 0.01], [0.17, 0.17], [0.245, 0.42], [0.25, 0.5], [0.1, 0.6], [0.001, 0.61]], top, 0.9, body, 0.66);
  lathe([[0.001, 0], [0.16, 0.02], [0.175, 0.1], [0.165, 0.14], [0.001, 0.15]], legs, 0.8, body, 0.68);
  if (skirt) lathe([[0.3, 0], [0.17, 0.36], [0.001, 0.37]], top, 0.6, body, 0.85).material.side = THREE.DoubleSide;
  part(new THREE.CylinderGeometry(0.058, 0.07, 0.14, 14), skin, 0, 1.52, 0, body);
  const head = new THREE.Group();
  head.position.set(0, 1.7, 0);
  body.add(head);
  part(ball(0.155), skin, 0, 0, 0, head).scale.set(0.93, 1.13, 0.97);
  for (const x of [-1, 1]) {
    part(ball(0.035), skin, x * 0.145, -0.005, 0, head).scale.set(0.5, 1, 0.8);
    part(ball(0.026), 0xf7f3ee, x * 0.052, 0.012, 0.128, head).scale.set(1.15, 0.75, 0.7);
    part(ball(0.0125), look.hair % 3 === 0 ? 0x2a1a10 : 0x35506b, x * 0.052, 0.012, 0.147, head);
    part(box(0.056, 0.011, 0.012), hair, x * 0.054, 0.05, 0.143, head).rotation.z = -x * 0.08;
  }
  part(ball(0.022), skin, 0, -0.033, 0.148, head).scale.set(0.9, 1.3, 1);
  part(capsule(0.009, 0.045), 0xa8524f, 0, -0.085, 0.133, head).rotation.z = Math.PI / 2;
  const cap = part(new THREE.SphereGeometry(0.168, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.54), hair, 0, 0.032, -0.012, head);
  cap.scale.set(0.98, 1.1, 1.02); cap.rotation.x = -0.4;
  if (girl) {
    part(capsule(0.12, 0.24), hair, 0, -0.1, -0.085, head).scale.z = 0.55;
    for (const x of [-0.135, 0.135]) part(capsule(0.035, 0.22), hair, x, -0.08, -0.02, head);
  }
  // iki hissəli ətraf
  const limb = (x, y, len, r, upper, lower) => {
    const root = new THREE.Group(); root.position.set(x, y, 0); body.add(root);
    part(new THREE.CylinderGeometry(r, r * 0.82, len, 14), upper, 0, -len / 2, 0, root);
    part(ball(r), upper, 0, 0, 0, root);
    const mid = new THREE.Group(); mid.position.y = -len; root.add(mid);
    part(ball(r * 0.82), lower, 0, 0, 0, mid);
    part(new THREE.CylinderGeometry(r * 0.82, r * 0.6, len, 14), lower, 0, -len / 2, 0, mid);
    return { root, mid, end: -len };
  };
  const armX = girl ? 0.225 : 0.28;
  const arms = [-armX, armX].map((x) => {
    const a = limb(x, 1.39, 0.29, girl ? 0.052 : 0.065, top, skin);
    part(ball(0.047), skin, 0, a.end - 0.04, 0, a.mid).scale.set(0.75, 1.25, 1);
    return a;
  });
  const feet = [-0.095, 0.095].map((x) => {
    const l = limb(x, 0.87, 0.4, girl ? 0.078 : 0.09, skirt ? skin : legs, skirt ? skin : legs);
    part(capsule(0.06, 0.14), skirt ? 0x6d1b2a : 0x1a1c22, 0, l.end - 0.02, 0.05, l.mid).rotation.x = Math.PI / 2;
    return l;
  });
  if (look.kit % 3) {
    const gear = uniform === 1 ? 0x46532f : 0x8f7a55, dark = uniform === 1 ? 0x1b1d17 : 0x4a3b28;
    part(box(0.43, 0.36, 0.34), gear, 0, 1.23, 0, body);                       // jilet
    for (const x of [-0.13, 0, 0.13]) part(box(0.1, 0.12, 0.06), dark, x, 1.13, 0.19, body);
    part(box(0.38, 0.46, 0.2), gear, 0, 1.22, -0.27, body);                    // çanta
    part(box(0.26, 0.14, 0.08), dark, 0, 1.13, -0.4, body);
    part(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 14), 0x6b6248, 0, 1.51, -0.27, body).rotation.z = Math.PI / 2;
    part(box(0.38, 0.07, 0.27), dark, 0, 0.93, 0, body);                       // kəmər
    part(new THREE.SphereGeometry(0.19, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), gear, 0, 0.055, -0.01, head).scale.set(1, 1.05, 1.08);
    part(new THREE.TorusGeometry(0.188, 0.014, 8, 32), dark, 0, 0.055, -0.01, head).rotation.x = Math.PI / 2;
    part(box(0.23, 0.045, 0.03), 0x0d1117, 0, 0.012, 0.15, head);              // eynək
    for (const a of arms) part(ball(0.075), dark, 0, 0, 0, a.mid).scale.set(1, 0.8, 1);
    for (const f of feet) {
      part(new THREE.CylinderGeometry(0.085, 0.09, 0.22, 14), dark, 0, f.end + 0.09, 0, f.mid);
      part(box(0.15, 0.1, 0.27), dark, 0, f.end - 0.02, 0.05, f.mid);
      part(ball(0.082), dark, 0, 0, 0.03, f.mid);
    }
  }
  if (uniform) {
    const cloth = camo(uniform);
    g.traverse((o) => { if (o.material?.color.getHex() === CAMO) { o.material.color.set(0xffffff); o.material.map = cloth; } });
  }
  g.userData = { body, head, arms, feet };
  return g;
}
function pose(g, walking, sitting, t, act) {
  const { body, head, arms, feet } = g.userData;
  const s = walking ? Math.sin(t * 8) : 0;
  feet.forEach((f, i) => {
    const d = i ? -s : s;
    f.root.rotation.x = sitting ? -1.5 : d * 0.6;
    f.mid.rotation.x = sitting ? 1.5 : walking ? Math.max(0, -d) * 0.9 : 0;
  });
  arms.forEach((a, i) => {
    const d = i ? s : -s, side = i ? 1 : -1;
    a.root.rotation.set(sitting ? -0.35 : d * 0.55, 0, side * 0.09);
    a.mid.rotation.x = sitting ? -0.95 : walking ? -0.35 : -0.12;
    a.mid.rotation.z = 0;
  });
  if (act === 'wave') { arms[1].root.rotation.set(0, 0, 2.5); arms[1].mid.rotation.set(0, 0, 0.5 + Math.sin(t * 9) * 0.45); }
  if (act === 'dance') arms.forEach((a, i) => { a.root.rotation.z = (i ? 1 : -1) * (2 + Math.sin(t * 6 + i * 3) * 0.5); a.mid.rotation.x = -0.6; });
  head.rotation.y = Math.sin(t * 0.7 + g.id) * 0.18;
  body.rotation.y = act === 'dance' ? Math.sin(t * 6) * 0.35 : 0;
  body.position.y = sitting ? -0.3 : walking ? Math.abs(Math.cos(t * 8)) * 0.04 : act === 'dance' ? Math.abs(Math.sin(t * 6)) * 0.12 : Math.sin(t * 2) * 0.008;
}

// Baş üstündəki ad və yazı
function bubble(name, text) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  x.textAlign = 'center';
  const lines = [];
  x.font = '30px system-ui';
  let line = '';
  for (const ch of text) { line += ch; if (x.measureText(line).width > 430) { lines.push(line); line = ''; } }
  if (line) lines.push(line);
  const shown = lines.slice(0, 4);
  const h = shown.length * 36 + 20;
  if (shown.length) {
    x.fillStyle = 'rgba(255,255,255,.95)';
    x.beginPath(); x.roundRect(20, 196 - h, 472, h, 24); x.fill();
    x.fillStyle = '#141824';
    shown.forEach((l, i) => x.fillText(l, 256, 196 - h + 40 + i * 36));
  }
  x.font = 'bold 28px system-ui';
  x.lineWidth = 6; x.strokeStyle = '#000a'; x.strokeText(name, 256, 236);
  x.fillStyle = '#ffd98a'; x.fillText(name, 256, 236);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  s.scale.set(2.6, 1.3, 1);
  s.position.y = 2.55;
  return s;
}
function label(g, name, text) {
  if (g.userData.text === name + text) return;
  if (g.userData.sprite) { g.userData.sprite.material.map.dispose(); g.userData.sprite.material.dispose(); g.remove(g.userData.sprite); }
  g.userData.text = name + text;
  g.userData.sprite = bubble(name, text);
  g.add(g.userData.sprite);
}

// Kiçik təkrarlanan toxuma (ot, taxta, daş)
function texture(base, dots, repeat) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i++) { x.fillStyle = dots[i % dots.length]; x.fillRect(Math.random() * 128, Math.random() * 128, 2, 2 + Math.random() * 4); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const skin = (mesh, tex) => { mesh.material.color.set(0xffffff); mesh.material.map = tex; return mesh; };
function makeSky(scene) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(70, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { top: { value: new THREE.Color() }, low: { value: new THREE.Color() } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 low; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(0.0, 0.5, h)), 1.0); \n#include <colorspace_fragment>\n }',
  }));
  const clouds = new THREE.Group();
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, fog: false });
  for (let i = 0; i < 7; i++) {
    const cloud = new THREE.Group();
    for (let j = 0; j < 5; j++) {
      const m = new THREE.Mesh(ball(1.1 + (j % 3) * 0.5), white);
      m.position.set(j * 1.3 - 2.6, (j % 2) * 0.5, 0); m.scale.y = 0.55; cloud.add(m);
    }
    cloud.position.set(-36 + i * 12, 9 + (i % 3) * 3, -34 - (i % 2) * 8); clouds.add(cloud);
  }
  const orb = new THREE.Mesh(ball(1.6), new THREE.MeshBasicMaterial({ color: 0xfff0b0, fog: false }));
  orb.position.set(9, 13, -38);
  const pos = [];
  for (let i = 0; i < 260; i++) pos.push(Math.sin(i * 91.3) * 45, 5 + Math.abs(Math.sin(i * 47.7)) * 30, -30 - Math.abs(Math.cos(i * 13.1)) * 25);
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.28, fog: false }));
  scene.add(dome, clouds, orb, stars);
  return { dome, clouds, white, orb, stars };
}

function bench(scene, x, z, ry) {
  const b = new THREE.Group();
  b.position.set(x, 0, z); b.rotation.y = ry;
  part(box(2.6, 0.1, 0.6), 0x8a5a34, 0, 0.5, 0, b);
  part(box(2.6, 0.5, 0.08), 0x8a5a34, 0, 0.92, -0.33, b);
  for (const sx of [-1.15, 1.15]) part(box(0.1, 0.5, 0.5), 0x2b2f36, sx, 0.25, 0, b);
  scene.add(b);
}
function buildPark(scene) {
  skin(part(new THREE.CircleGeometry(60, 48), 0x4f8a3c, 0, 0, 0, scene), texture('#4c8a39', ['#3d7a2e', '#62a047', '#56923f'], [40, 40])).rotation.x = -Math.PI / 2;
  skin(part(box(3, 0.02, 22), 0xbfae8a, 0, 0.01, 0, scene), texture('#bcab87', ['#a8967a', '#cdbf9d', '#9d8b6c'], [2, 14]));
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2, r = 11 + (i % 4) * 2.2, x = Math.cos(a) * r, z = Math.sin(a) * r;
    part(new THREE.CylinderGeometry(0.18, 0.28, 1.6, 8), 0x6b4a2b, x, 0.8, z, scene);
    for (const [dx, dy, dz, s] of [[0, 2.4, 0, 1], [-0.7, 2.0, 0.2, 0.7], [0.7, 2.1, -0.1, 0.72], [0.1, 3.2, 0, 0.66]]) {
      part(new THREE.IcosahedronGeometry(s * (0.95 + (i % 3) * 0.2), 2), [0x2f6b33, 0x3f7f3a, 0x4c8f3f][(i + Math.round(dy * 3)) % 3], x + dx, dy, z + dz, scene);
    }
  }
  bench(scene, -4.9, 1.6, Math.PI / 2);
  bench(scene, 4.9, 1.6, -Math.PI / 2);
  part(new THREE.CylinderGeometry(1.7, 1.9, 0.5, 32), 0xbfc5cc, 0, 0.25, -5.5, scene);
  part(new THREE.CylinderGeometry(1.45, 1.45, 0.05, 32), 0x3fa9d8, 0, 0.52, -5.5, scene);
  part(new THREE.CylinderGeometry(0.15, 0.25, 1.4, 12), 0xbfc5cc, 0, 1.1, -5.5, scene);
  part(ball(0.35), 0x7fd0f0, 0, 1.95, -5.5, scene);
  for (let i = 0; i < 60; i++) {
    const x = Math.sin(i * 12.9) * 9, z = Math.cos(i * 7.3) * 9;
    if (Math.abs(x) > 2.2) part(ball(0.09), [0xff6b81, 0xffd166, 0xb388ff, 0xffffff][i % 4], x, 0.1, z, scene);
  }
}
function buildHome(scene) {
  skin(part(box(12, 0.1, 11), 0x9a6b43, 0, -0.05, 0, scene), texture('#9a6b43', ['#7f5532', '#aa7b52', '#8d603b'], [6, 3]));
  part(box(12, 4, 0.2), 0xe8ddcb, 0, 2, -5.4, scene);
  for (const x of [-6, 6]) part(box(0.2, 4, 11), 0xd9ccb8, x, 2, 0, scene);
  for (const x of [-3, 3]) part(box(2, 1.6, 0.05), 0x8fd3ff, x, 2.4, -5.28, scene);
  part(box(4.2, 0.45, 1), 0x34495e, 0, 0.27, -3.4, scene);
  part(box(4.2, 0.8, 0.3), 0x34495e, 0, 0.8, -4, scene);
  for (const [x, ry] of [[-3, Math.PI / 2], [3, -Math.PI / 2]]) bench(scene, x, -0.6, ry);
  part(new THREE.CylinderGeometry(2, 2, 0.02, 40), 0x7b2d3b, 0, 0.01, -1.1, scene);
  part(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 32), 0x4a2f1d, 0, 0.55, -1.3, scene);
  part(new THREE.CylinderGeometry(0.08, 0.2, 0.55, 12), 0x4a2f1d, 0, 0.27, -1.3, scene);
  part(ball(0.35), 0xffe3a3, 4.8, 2.3, -4.4, scene);
  part(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 8), 0x222222, 4.8, 1.05, -4.4, scene);
}

function setWeather(kind) {
  const w = {
    sun: [0x9fd3ff, 2.6, 1.6, 0xfff2d6], rain: [0x6d7885, 0.7, 1.1, 0xc4cfda],
    night: [0x0b1026, 0.5, 0.65, 0x8fa8ff], snow: [0xc9d3de, 1.2, 1.7, 0xffffff],
  }[kind] || [0x9fd3ff, 2.6, 1.6, 0xfff2d6];
  const tones = { sun: [0x2f7fe0, 0xcfe8ff], rain: [0x3b4452, 0x8a95a3], night: [0x03061a, 0x1c2a55], snow: [0x8d9bb0, 0xe6ecf3] }[kind] || [0x2f7fe0, 0xcfe8ff];
  S.air.dome.material.uniforms.top.value.set(tones[0]); S.air.dome.material.uniforms.low.value.set(tones[1]);
  S.air.white.color.set({ sun: 0xffffff, rain: 0x7d8694, night: 0x26304f, snow: 0xf2f5f9 }[kind] || 0xffffff);
  S.air.stars.visible = kind === 'night';
  S.air.orb.visible = kind === 'sun' || kind === 'night';
  S.air.orb.material.color.set(kind === 'night' ? 0xdfe6ff : 0xfff0b0);
  S.scene.background = new THREE.Color(tones[1]);
  S.scene.fog = new THREE.Fog(tones[1], 24, 60);
  S.sun.intensity = w[1]; S.sky.intensity = w[2]; S.sun.color.set(w[3]);
  if (S.drops) { S.scene.remove(S.drops); S.drops.geometry.dispose(); S.drops.material.dispose(); S.drops = null; }
  if (S.room === 'park' && (kind === 'rain' || kind === 'snow')) {
    const pos = new Float32Array(900 * 3);
    for (let i = 0; i < pos.length; i += 3) { pos[i] = Math.random() * 30 - 15; pos[i + 1] = Math.random() * 10; pos[i + 2] = Math.random() * 30 - 15; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    S.drops = new THREE.Points(geo, new THREE.PointsMaterial({ color: kind === 'rain' ? 0xbcd7ff : 0xffffff, size: kind === 'rain' ? 0.06 : 0.11 }));
    S.drops.userData.speed = kind === 'rain' ? 11 : 1.3;
    S.scene.add(S.drops);
  }
}

// ---------- Səs (WebRTC) ----------
const ice = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
function closePeer(id) {
  const p = S.peers.get(id);
  if (!p) return;
  p.pc.close(); p.audio.remove();
  S.peers.delete(id);
}
function makePeer(id) {
  closePeer(id);
  const pc = new RTCPeerConnection(ice);
  const audio = document.createElement('audio');
  audio.autoplay = true;
  S.root.append(audio);
  pc.ontrack = (e) => { audio.srcObject = e.streams[0] || new MediaStream([e.track]); audio.play().catch(() => {}); };
  for (const t of S.mic.getTracks()) pc.addTrack(t, S.mic);
  const peer = { pc, audio, born: Date.now() };
  S.peers.set(id, peer);
  return peer;
}
async function describe(scene, id, pc, description) {
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState !== 'complete') await new Promise((ok) => {
    const done = () => pc.iceGatheringState === 'complete' && ok();
    pc.addEventListener('icegatheringstatechange', done);
    setTimeout(ok, 2000);
  });
  if (S === scene && pc.signalingState !== 'closed') S.outbox.push({ to: id, data: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } });
}
async function voiceStep(r) {
  const scene = S;
  const live = new Map(r.players.filter((p) => p.voice).map((p) => [p.id, p]));
  for (const [id, p] of S.peers) {
    if (!S.mic || !live.has(id) || p.pc.connectionState === 'failed'
      || (p.pc.connectionState !== 'connected' && Date.now() - p.born > 15000)) closePeer(id);
  }
  if (!S.mic) return;
  for (const { from, data } of r.signals) {
    if (S !== scene || !S.mic || !live.has(from)) continue;
    if (data.type === 'offer') {
      const { pc } = makePeer(from);
      await pc.setRemoteDescription(data);
      await describe(scene, from, pc, await pc.createAnswer());
    } else {
      const pc = S.peers.get(from)?.pc;
      if (pc?.signalingState === 'have-local-offer') await pc.setRemoteDescription(data);
    }
  }
  // Təklifi kiçik nömrəli göndərir ki, toqquşma olmasın
  for (const id of live.keys()) {
    if (S !== scene || !S.mic || S.peers.has(id) || r.id > id) continue;
    const { pc } = makePeer(id);
    await describe(scene, id, pc, await pc.createOffer());
  }
}

async function sync() {
  const scene = S;
  if (!scene) return;
  const m = scene.me;
  const words = scene.toSay; scene.toSay = '';
  const signals = scene.outbox.splice(0);
  try {
    const r = await json('world', 'POST', { room: scene.room, x: m.position.x, z: m.position.z, ry: m.rotation.y,
      sit: scene.sit, act: scene.act, voice: !!scene.mic, look: scene.look, say: words, signals });
    if (S !== scene) return;
    if (r.warning) say(r.warning);
    scene.status.textContent = `${scene.room === 'park' ? '🌳 Park' : '🏠 Ev'} · burada ${r.players.length + 1} nəfər`;
    const seen = new Set();
    for (const p of r.players) {
      seen.add(p.id);
      let o = scene.others.get(p.id);
      const key = JSON.stringify(p.look);
      if (o && o.key !== key) { scene.scene.remove(o.g); o = null; }
      if (!o) {
        o = { g: avatar(p.look), key };
        o.g.position.set(p.x, 0, p.z);
        scene.scene.add(o.g);
        scene.others.set(p.id, o);
      }
      o.to = p;
      label(o.g, `Qonaq ${String(p.id).slice(-4)}${p.voice ? ' 🎤' : ''}`, p.say);
    }
    for (const [id, o] of scene.others) if (!seen.has(id)) { scene.scene.remove(o.g); scene.others.delete(id); closePeer(id); }
    await voiceStep(r);
  } catch (e) {
    if (S === scene) scene.status.textContent = e.message;
  }
  if (S === scene) scene.timer = setTimeout(sync, 900);
}

function frame(now) {
  if (!S) return;
  const dt = Math.min(0.05, (now - (S.last || now)) / 1000); S.last = now;
  const t = now / 1000, m = S.me;
  let walking = false;
  if (S.target) {
    const dx = S.target.x - m.position.x, dz = S.target.z - m.position.z, d = Math.hypot(dx, dz);
    if (d > 0.08) {
      walking = true;
      const step = Math.min(d, 3 * dt);
      m.position.x += (dx / d) * step; m.position.z += (dz / d) * step; m.rotation.y = Math.atan2(dx, dz);
    } else {
      if (S.seat) { S.sit = true; m.rotation.y = S.seat[2]; S.seat = null; }
      S.target = null;
    }
  }
  if (walking || now > S.actUntil) S.act = '';
  pose(m, walking, S.sit, t, S.act);
  for (const o of S.others.values()) {
    const p = o.to, g = o.g;
    const d = Math.hypot(p.x - g.position.x, p.z - g.position.z);
    g.position.x += (p.x - g.position.x) * Math.min(1, dt * 4);
    g.position.z += (p.z - g.position.z) * Math.min(1, dt * 4);
    g.rotation.y = p.ry;
    pose(g, d > 0.15, p.sit && d <= 0.15, t, p.act);
  }
  // Yaxın dayananların yazıları bir-birinin üstünə düşməsin
  const placed = [];
  for (const g of [m, ...[...S.others.values()].map((o) => o.g)]) {
    const level = placed.filter((q) => Math.hypot(q.x - g.position.x, q.z - g.position.z) < 1.8).length;
    if (g.userData.sprite) g.userData.sprite.position.y = 2.45 + Math.min(level, 3) * 0.75;
    placed.push(g.position);
  }
  for (const c of S.air.clouds.children) c.position.x = c.position.x > 42 ? -42 : c.position.x + dt * 0.5;
  if (S.drops) {
    const a = S.drops.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) { let y = a.getY(i) - S.drops.userData.speed * dt; if (y < 0) y += 10; a.setY(i, y); }
    a.needsUpdate = true;
  }
  S.camera.position.lerp(new THREE.Vector3(m.position.x * 0.8, 4.6, m.position.z + 7), Math.min(1, dt * 3));
  S.camera.lookAt(m.position.x, 1.2, m.position.z);
  S.renderer.render(S.scene, S.camera);
  S.raf = requestAnimationFrame(frame);
}

function leave() {
  if (!S) return;
  clearTimeout(S.timer); cancelAnimationFrame(S.raf);
  for (const id of [...S.peers.keys()]) closePeer(id);
  S.mic?.getTracks().forEach((t) => t.stop());
  S.scene.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
  S.renderer.dispose(); S.renderer.forceContextLoss();
  S.root.replaceChildren();
  S = null;
  document.body.classList.remove('inworld');
}

const saved = () => { try { return JSON.parse(localStorage.getItem('look')) || {}; } catch { return {}; } };

// Avatar seçimi, sonra dünyaya giriş
async function enter() {
  leave();
  const root = document.getElementById('world');
  root.replaceChildren();
  const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  if (!await whoami()) { root.append(make('a', { href: '#files', textContent: 'Sanal dünya üçün əvvəlcə daxil ol' })); return; }
  const old = saved();
  const pick = (key, title, names) => {
    const s = make('select', {}, ...names.map((n, i) => make('option', { value: i, textContent: n })));
    s.value = old[key] ?? 0;
    return { key, s, row: make('label', {}, title, s) };
  };
  const colors = ['Mavi', 'Qırmızı', 'Yaşıl', 'Bənövşəyi', 'Sarı', 'Qara', 'Ağ', 'Çəhrayı'];
  const picks = [pick('g', 'Avatar', ['Oğlan', 'Qız']), pick('skin', 'Dəri rəngi', ['Açıq', 'Buğdayı', 'Qarabuğdayı', 'Tünd']),
    pick('hair', 'Saç', ['Qara', 'Şabalıdı', 'Qonur', 'Sarışın', 'Qızılı-qırmızı', 'Tünd boz']), pick('top', 'Üst geyim', colors), pick('legs', 'Alt geyim', colors), pick('kit', 'Forma', ['Gündəlik', 'Döyüş forması (yaşıl)', 'Döyüş forması (səhra)'])];
  const room = make('select', {}, make('option', { value: 'park', textContent: '🌳 Park' }), make('option', { value: 'home', textContent: '🏠 Ev' }));
  const form = make('form', { className: 'card' }, make('b', { textContent: '🌍 Sanal dünya' }),
    make('small', { textContent: 'Avatarını seç. Yerə toxunub gəz, skamyaya toxunub otur. Səsli söhbətdə qarşı tərəf IP ünvanını görə bilər.' }),
    ...picks.map((p) => p.row), make('label', {}, 'Məkan', room), make('button', { textContent: 'Daxil ol' }));
  form.onsubmit = (e) => {
    e.preventDefault();
    const look = Object.fromEntries(picks.map((p) => [p.key, Number(p.s.value)]));
    try { localStorage.setItem('look', JSON.stringify(look)); } catch {}
    try { start(root, make, room.value, look); } catch { root.replaceChildren(make('p', { textContent: 'Bu cihaz 3D qrafikanı açmır.' })); }
  };
  root.append(form);
}

function start(root, make, room, look) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const status = make('small', { textContent: 'Qoşulur...' });
  const input = make('input', { maxLength: 120, placeholder: 'Yaz, başının üstündə görünsün', autocomplete: 'off' });
  const chat = make('form', { className: 'row' }, input, make('button', { textContent: '➤' }));
  const weather = make('select', { ariaLabel: 'Hava' }, ...[['sun', '☀️ Günəşli'], ['rain', '🌧️ Yağışlı'], ['snow', '❄️ Qarlı'], ['night', '🌙 Gecə']]
    .map(([value, textContent]) => make('option', { value, textContent })));
  const mic = make('button', { type: 'button', textContent: '🎤 Səsi aç' });
  const gesture = (act, icon, title) => make('button', { type: 'button', className: 'ghost', textContent: icon, title, ariaLabel: title,
    onclick: () => { if (S) { S.act = act; S.actUntil = performance.now() + 4000; S.sit = false; } } });
  const wave = gesture('wave', '👋', 'Əl elə'), dance = gesture('dance', '💃', 'Rəqs et');
  const exit = make('button', { type: 'button', className: 'ghost', textContent: 'Çıx' });
  const view = make('div', { className: 'view' }, renderer.domElement);
  root.replaceChildren(status, view, chat, make('div', { className: 'row' }, mic, wave, dance, weather, exit));
  document.body.classList.add('inworld');

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  const sky = new THREE.HemisphereLight(0xdfefff, 0x55483a, 1.6);
  const sun = new THREE.DirectionalLight(0xfff2d6, 2.6);
  sun.position.set(7, 12, 6); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
  scene.add(sky, sun);
  const air = makeSky(scene);
  (room === 'home' ? buildHome : buildPark)(scene);
  const me = avatar(look);
  me.position.set(Math.random() * 4 - 2, 0, 2 + Math.random());
  scene.add(me);
  label(me, 'Sən', '');
  camera.position.set(0, 4.6, 10);

  S = { air, root, room, look, renderer, scene, camera, sun, sky, me, status, others: new Map(), peers: new Map(), outbox: [], toSay: '' };
  setWeather('sun');
  weather.onchange = () => setWeather(weather.value);

  renderer.domElement.onpointerdown = (e) => {
    const r = renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera({ x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -((e.clientY - r.top) / r.height) * 2 + 1 }, camera);
    const hit = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3), new THREE.Vector3());
    if (!hit) return;
    const limit = room === 'home' ? 5 : 11;
    const seat = SEATS[room].find(([x, z]) => Math.hypot(hit.x - x, hit.z - z) < 0.8);
    S.sit = false; S.seat = seat || null;
    S.target = seat ? { x: seat[0], z: seat[1] } : { x: Math.max(-limit, Math.min(limit, hit.x)), z: Math.max(room === 'home' ? -2.4 : -11, Math.min(limit, hit.z)) };
  };
  let clearMine;
  chat.onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    if (SAFE.hasLink(text)) return say('Link yazmaq qadağandır');
    S.toSay = text; input.value = '';
    label(S.me, 'Sən', text);
    clearTimeout(clearMine);
    clearMine = setTimeout(() => S && label(S.me, 'Sən', ''), 8000);
  };
  mic.onclick = async () => {
    const scene0 = S;
    if (S.mic) {
      S.mic.getTracks().forEach((t) => t.stop()); S.mic = null;
      for (const id of [...S.peers.keys()]) closePeer(id);
      mic.textContent = '🎤 Səsi aç';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (S !== scene0) return stream.getTracks().forEach((t) => t.stop());
      S.mic = stream; mic.textContent = '🔇 Səsi bağla';
    } catch { say('Mikrofona icazə verilmədi'); }
  };
  exit.onclick = () => { location.hash = ''; };
  S.raf = requestAnimationFrame(frame);
  sync();
}

window.WORLD = { enter, leave };
