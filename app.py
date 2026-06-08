# Ejecutar en Blender: Scripting > New > Pegar > Run Script
import bpy, math

def limpiar():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()

def exportar_glb(nombre):
    bpy.ops.export_scene.gltf(
        filepath=f"/tmp/{nombre}.glb",
        export_format='GLB',
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT'
    )

# ── MODELO 1: Residuo orgánico (manzana) ──────────────────────
limpiar()
# Cuerpo manzana
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, location=(0,0,0.5))
apple = bpy.context.object
apple.name = "Manzana"
apple.scale = (1, 1, 1.1)
mat = bpy.data.materials.new("Mat_Organico")
mat.use_nodes = True
mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.8, 0.15, 0.1, 1)
apple.data.materials.append(mat)
# Tallo
bpy.ops.mesh.primitive_cylinder_add(radius=0.04, depth=0.25, location=(0,0,1.08))
tallo = bpy.context.object
tallo.name = "Tallo"
mat2 = bpy.data.materials.new("Mat_Tallo")
mat2.use_nodes = True
mat2.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.25, 0.15, 0.05, 1)
tallo.data.materials.append(mat2)
exportar_glb("organico")

# ── MODELO 2: Residuo reciclable (botella PET) ─────────────────
limpiar()
bpy.ops.mesh.primitive_cylinder_add(radius=0.3, depth=1.2, location=(0,0,0.6))
body = bpy.context.object; body.name = "Cuerpo_Botella"
mat3 = bpy.data.materials.new("Mat_PET")
mat3.use_nodes = True
bsdf = mat3.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (0.2, 0.5, 1.0, 1)
bsdf.inputs["Transmission"].default_value = 0.85
bsdf.inputs["Roughness"].default_value = 0.05
body.data.materials.append(mat3)
bpy.ops.mesh.primitive_cylinder_add(radius=0.1, depth=0.3, location=(0,0,1.35))
cuello = bpy.context.object; cuello.name = "Cuello"
cuello.data.materials.append(mat3)
bpy.ops.mesh.primitive_cylinder_add(radius=0.12, depth=0.12, location=(0,0,1.56))
tapa = bpy.context.object; tapa.name = "Tapa"
mat4 = bpy.data.materials.new("Mat_Tapa")
mat4.use_nodes = True
mat4.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.1, 0.8, 0.2, 1)
tapa.data.materials.append(mat4)
exportar_glb("reciclable")

# ── MODELO 3: Residuo peligroso (batería) ─────────────────────
limpiar()
bpy.ops.mesh.primitive_cylinder_add(radius=0.35, depth=1.0, location=(0,0,0.5))
bat = bpy.context.object; bat.name = "Bateria"
mat5 = bpy.data.materials.new("Mat_Bateria")
mat5.use_nodes = True
bsdf5 = mat5.node_tree.nodes["Principled BSDF"]
bsdf5.inputs["Base Color"].default_value = (0.05, 0.05, 0.05, 1)
bsdf5.inputs["Metallic"].default_value = 0.9
bsdf5.inputs["Roughness"].default_value = 0.2
bat.data.materials.append(mat5)
# Terminal positivo
bpy.ops.mesh.primitive_cylinder_add(radius=0.08, depth=0.1, location=(0,0,1.05))
pos = bpy.context.object; pos.name = "Terminal_Pos"
mat6 = bpy.data.materials.new("Mat_Terminal")
mat6.use_nodes = True
mat6.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.9, 0.7, 0.0, 1)
mat6.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 1.0
pos.data.materials.append(mat6)
exportar_glb("peligroso")

print("✅ Modelos exportados en /tmp/")