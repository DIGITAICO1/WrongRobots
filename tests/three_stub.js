
const generic = () => { const f = function(){}; return new Proxy(f, { get(t,k){ if (k in t) return t[k]; if (typeof k === 'symbol') return undefined; return (t[k] = generic()); }, set(t,k,v){ t[k]=v; return true; }, apply(){ return generic(); }, construct(){ return generic(); } }); };
class V3 { constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;} set(x,y,z){this.x=x;this.y=y;this.z=z;return this;} setScalar(s){this.x=this.y=this.z=s;return this;} copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;} }
class Base {
  constructor(a,b){
    this.userData={}; this.position=new V3(); this.rotation=new V3(); this.scale=new V3(1,1,1);
    this.visible=true; this.children=[]; this.material=b; this.geometry=a; this.intensity=0; this.target=null;
    return new Proxy(this,{ get(t,k){ if (k in t) return t[k]; if (typeof k==='symbol') return undefined; return (t[k]=generic()); }, set(t,k,v){ t[k]=v; return true; } });
  }
  add(...a){ this.children.push(...a); return this; }
  remove(){ return this; } clear(){ this.children=[]; } traverse(){ } clone(){ return new this.constructor(this.geometry,this.material); }
  setMatrixAt(){} setFromPoints(){ return this; } rotateX(){ return this; } updateProjectionMatrix(){} dispose(){} lookAt(){}
  makeTranslation(){ return this; } makeScale(){ return this; } setPosition(){ return this; }
  render(){ globalThis.__renders=(globalThis.__renders||0)+1; } setSize(){} setPixelRatio(){}
}

export const ACESFilmicToneMapping = 1;
export class AmbientLight extends Base {}
export class BoxGeometry extends Base {}
export class BufferGeometry extends Base {}
export class CanvasTexture extends Base {}
export class CircleGeometry extends Base {}
export class Color extends Base {}
export class CylinderGeometry extends Base {}
export class ConeGeometry extends Base {}
export class CapsuleGeometry extends Base {}
export class DirectionalLight extends Base {}
export class FogExp2 extends Base {}
export class Group extends Base {}
export class HemisphereLight extends Base {}
export class InstancedMesh extends Base {}
export class Line extends Base {}
export class LineBasicMaterial extends Base {}
export class Matrix4 extends Base {}
export class Mesh extends Base {}
export class MeshBasicMaterial extends Base {}
export class MeshStandardMaterial extends Base {}
export class Object3D extends Base {}
export class PerspectiveCamera extends Base {}
export class PlaneGeometry extends Base {}
export class PointLight extends Base {}
export const RepeatWrapping = 1000;
export const SRGBColorSpace = 'srgb';
export class Scene extends Base {}
export class SphereGeometry extends Base {}
export class SpotLight extends Base {}
export class Sprite extends Base { constructor(m){ super(null, m); } }
export class SpriteMaterial extends Base {}
export class Vector3 extends Base {}
export class Vector2 extends Base {}
export class Euler extends Base {}
export class Quaternion extends Base {}
export class Points extends Base {}
export class PointsMaterial extends Base {}
export class BufferAttribute extends Base {}
export class TorusGeometry extends Base {}
export const AdditiveBlending = 2;
export const DoubleSide = 2;
export class WebGLRenderer extends Base {}