// Deixa um .glb leve para o celular: texturas menores, animação sem quadros
// repetidos, formas do rosto esparsas e geometria compactada (meshopt).
//
//   node blender/otimizar.mjs entrada.glb saida.glb [lado máximo das texturas]
//
// As bibliotecas não fazem parte do app: npm i @gltf-transform/core
// @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp
// numa pasta qualquer, e aponte GLTF_LIBS para o node_modules dela.
import { createRequire } from 'node:module';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const libs = process.env.GLTF_LIBS;
const require = createRequire(libs ? join(libs, 'x.js') : import.meta.url);
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
const { NodeIO, PropertyType } = await load('@gltf-transform/core');
const { ALL_EXTENSIONS } = await load('@gltf-transform/extensions');
const { dedup, meshopt, prune, resample, sparse, textureCompress, weld } = await load('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder } = await load('meshoptimizer');
const sharp = (await load('sharp')).default;

const [input, output, max = '1024'] = process.argv.slice(2);
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);

// Formas do rosto quase zeradas (abaixo de 0,02 mm) viram zero: comprimem melhor.
for (const mesh of doc.getRoot().listMeshes())
  for (const prim of mesh.listPrimitives())
    for (const target of prim.listTargets()) {
      const acc = target.getAttribute('POSITION');
      if (!acc) continue;
      const array = acc.getArray().slice();
      for (let i = 0; i < array.length; i++) if (Math.abs(array[i]) < 2e-5) array[i] = 0;
      acc.setArray(array);
    }

await doc.transform(
  dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.TEXTURE, PropertyType.MATERIAL] }),
  weld(),
  resample(),
  prune({ keepLeaves: true, keepAttributes: false }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 80, resize: [Number(max), Number(max)] }),
  sparse({ ratio: 0.5 }),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' }),
);
await io.write(output, doc);
const kb = (f) => Math.round(statSync(f).size / 1024);
console.log(`${output.split(/[\\/]/).pop()}: ${kb(input)} KB -> ${kb(output)} KB`);
