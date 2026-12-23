# Three.js

`three.js`는 Three.js 0.187.0(MIT 라이선스)에서 이 프로젝트가 쓰는 부분만 골라 일반 스크립트로 변환한 파일입니다. 전역 이름은 `THREE`입니다. 직접 고치지 않습니다.

요즘 Three.js는 모듈 형식으로만 배포되고, 브라우저는 더블클릭으로 연 화면(file://)에서 모듈을 막습니다. 그래서 변환이 필요합니다.

다시 만드는 방법 (버전을 올리거나 새 기능을 쓸 때만 필요):

1. 빈 폴더에서 `npm install --ignore-scripts three@0.187.0 esbuild@0.28.2`
2. 아래 내용을 `entry.js`로 저장
3. `npx esbuild entry.js --bundle --minify --format=iife --global-name=THREE --target=es2020 --legal-comments=inline --outfile=three.js`

```js
export {
  WebGLRenderer, Scene, PerspectiveCamera, Color, Vector3, Matrix4, Object3D, Group, Mesh, InstancedMesh, Points, Line, LineSegments,
  BufferGeometry, BufferAttribute, Float32BufferAttribute, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, CircleGeometry, TubeGeometry, EdgesGeometry, Curve, CatmullRomCurve3,
  MeshStandardMaterial, MeshBasicMaterial, LineBasicMaterial, LineDashedMaterial, PointsMaterial, CanvasTexture,
  HemisphereLight, DirectionalLight, GridHelper, Box3, MathUtils, DoubleSide, BackSide, RepeatWrapping, REVISION,
} from "three";
export { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
```
