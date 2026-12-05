
import bpy
import bmesh
import math
import os
import sys

PENCIL_LEN = 0.182
HEX_R = 0.0035
TIP_LEN = 0.015
FERRULE_LEN = 0.016
CAP_LEN = 0.014

ERASER_W = 0.040
ERASER_D = 0.020
ERASER_H = 0.012


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, rgba, roughness=0.5, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def link(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def cylinder_x(name, a, b, radius, verts, mat):
    center = (a + b) / 2 - PENCIL_LEN / 2
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=radius, depth=b - a,
        location=(center, 0.0, HEX_R), rotation=(0.0, math.pi / 2, 0.0),
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def cone_x(name, a, b, base_radius, tip_radius, verts, mat):
    center = (a + b) / 2 - PENCIL_LEN / 2
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=base_radius, radius2=tip_radius, depth=b - a,
        location=(center, 0.0, HEX_R), rotation=(0.0, -math.pi / 2, 0.0),
    )
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    return obj


def build_pencil(mats):
    cap_start = PENCIL_LEN - CAP_LEN
    ferrule_start = cap_start - FERRULE_LEN
    cone_tip_radius = 0.0006

    cone_x("pencil_tip", 0.0, TIP_LEN, HEX_R, cone_tip_radius, 6, mats["wood"])
    cylinder_x("pencil_body", TIP_LEN, ferrule_start, HEX_R, 6, mats["wood"])
    cylinder_x("pencil_ferrule", ferrule_start, cap_start, HEX_R * 1.08, 12, mats["metal"])
    cylinder_x("pencil_eraser", cap_start, PENCIL_LEN, HEX_R * 1.05, 12, mats["pink"])

    cone_x("pencil_graphite", 0.0, TIP_LEN * 0.35, cone_tip_radius * 2.2, 0.0002, 8, mats["graphite"])


def rounded_slab(name, size_x, size_y, height, radius, mat, center_x=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * size_x + center_x
        v.co.y = v.co.y * size_y
        v.co.z = (v.co.z + 0.5) * height
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=radius, offset_type='OFFSET',
                    segments=3, profile=0.5, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    return link(obj)


def build_eraser(mats):
    rounded_slab("eraser_body", ERASER_W, ERASER_D, ERASER_H, 0.003, mats["pink"])
    rounded_slab("eraser_sleeve", ERASER_W * 0.3 + 0.002, ERASER_D + 0.001, ERASER_H + 0.0008,
                 0.003, mats["sleeve"], center_x=ERASER_W / 2 - ERASER_W * 0.15)


def export(objects, path):
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(path),
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_normals=True,
        export_cameras=False,
        export_lights=False,
    )


def output_dir():
    argv = sys.argv
    if "--" in argv:
        idx = argv.index("--")
        if idx + 1 < len(argv):
            return argv[idx + 1]
    project = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(project, "models")


def build_materials():
    return {
        "wood": make_material("pencil_wood", (0.95, 0.76, 0.19, 1.0), roughness=0.55),
        "graphite": make_material("pencil_graphite", (0.08, 0.08, 0.09, 1.0), roughness=0.6),
        "metal": make_material("pencil_metal", (0.72, 0.74, 0.78, 1.0), roughness=0.3, metallic=0.9),
        "pink": make_material("eraser_pink", (0.96, 0.64, 0.71, 1.0), roughness=0.8),
        "sleeve": make_material("eraser_sleeve_blue", (0.18, 0.37, 0.70, 1.0), roughness=0.6),
    }


def main():
    out = output_dir()

    reset_scene()
    build_pencil(build_materials())
    pencil_objects = [o for o in bpy.context.scene.objects if o.name.startswith("pencil_")]
    export(pencil_objects, os.path.join(out, "pencil.glb"))

    reset_scene()
    build_eraser(build_materials())
    eraser_objects = [o for o in bpy.context.scene.objects if o.name.startswith("eraser_")]
    export(eraser_objects, os.path.join(out, "eraser.glb"))

    print(f"[supplies] GLBs exportados em: {os.path.abspath(out)}")


if __name__ == "__main__":
    main()
