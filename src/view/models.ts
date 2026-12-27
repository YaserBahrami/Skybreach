import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { dyes } from '../profile'

export class Models {
  private templates = new Map<string, T.Group>()
  private variants = new Map<string, T.Material>()
  async load(names = ['islands', 'fortress']) {
    const loader = new GLTFLoader()
    for (const gltf of await Promise.all(
      names.map((name) => loader.loadAsync('./' + name + '.glb')),
    )) {
      for (const obj of gltf.scene.children) {
        const group = new T.Group()
        group.add(obj.clone())
        group.traverse((o) => {
          if (!(o instanceof T.Mesh)) return
          o.castShadow = o.receiveShadow = true
          o.material.metalness = 0
          o.material.roughness = 0.85
        })
        this.templates.set(obj.name, group)
      }
    }
  }
  make(name: string, dye = 0, damage = 0) {
    const obj = this.templates.get(name)!.clone()
    obj.traverse((o) => {
      if (!(o instanceof T.Mesh)) return
      const mat = o.material as T.MeshStandardMaterial
      const team = mat.name.startsWith('Team')
      if (!team && !damage) return
      const key = mat.name + ':' + (team ? dye : 0) + ':' + damage
      if (!this.variants.has(key)) {
        const colored = mat.clone()
        if (team) colored.color.set(dyes[dye].color)
        if (damage) colored.color.lerp(new T.Color('#582d2b'), damage * 0.32)
        this.variants.set(key, colored)
      }
      o.material = this.variants.get(key)!
    })
    return obj
  }
}
