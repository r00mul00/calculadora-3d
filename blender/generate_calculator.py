
import bpy
import bmesh
import math
import os
import sys

from mathutils import Vector

BODY_W = 0.108
BODY_H = 0.221
BODY_T = 0.016
FEET_H = 0.0025
BODY_R = 0.004

KEY_SIZE = 0.021
KEY_PITCH = 0.0245
KEY_H = 0.011
KEY_R = 0.0025

SCREEN_W = 0.090
SCREEN_H = 0.044
SCREEN_T = 0.003
SOLAR_W = 0.090
SOLAR_H = 0.010

KEY_LAYOUT = [
    ["key_clear", "key_del", "key_percent", "key_div"],
    ["key_7", "key_8", "key_9", "key_mul"],
    ["key_4", "key_5", "key_6", "key_sub"],
    ["key_1", "key_2", "key_3", "key_add"],
    ["key_0", "key_dot", "key_sign", "key_equal"],
]

KEY_CATEGORY = {
    "key_clear": "fn", "key_del": "fn", "key_percent": "fn", "key_sign": "fn",
    "key_div": "op", "key_mul": "op", "key_sub": "op", "key_add": "op", "key_equal": "op",
}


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


def build_materials():
    return {
        "body": make_material("body_plastic", (0.14, 0.15, 0.17, 1.0), roughness=0.42),
        "feet": make_material("rubber_foot", (0.03, 0.03, 0.03, 1.0), roughness=0.85),
        "solar": make_material("solar_panel", (0.10, 0.16, 0.30, 1.0), roughness=0.25, metallic=0.2),
        "lcd_frame": make_material("lcd_frame", (0.04, 0.04, 0.05, 1.0), roughness=0.3),
        "lcd_display": make_material("lcd_display", (0.72, 0.78, 0.66, 1.0), roughness=0.2),
        "key_label": make_material("key_label", (1.0, 1.0, 1.0, 1.0), roughness=0.4),
        "key_digit": make_material("key_digit_body", (0.92, 0.91, 0.88, 1.0), roughness=0.38),
        "key_fn": make_material("key_fn_body", (0.73, 0.77, 0.81, 1.0), roughness=0.38),
        "key_op": make_material("key_op_body", (0.95, 0.56, 0.22, 1.0), roughness=0.38),
    }


def rounded_slab(name, size_x, size_y, z0, height, radius, segments, materials,
                 top_slot=None, center_xy=(0.0, 0.0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * size_x + center_xy[0]
        v.co.y = v.co.y * size_y + center_xy[1]
        v.co.z = (v.co.z + 0.5) * height + z0

    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=radius,
        offset_type='OFFSET',
        segments=segments,
        profile=0.5,
        affect='EDGES',
        clamp_overlap=True,
    )
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    uv_layer = bm.loops.layers.uv.verify()
    min_x = center_xy[0] - size_x / 2
    min_y = center_xy[1] - size_y / 2
    for face in bm.faces:
        is_top = face.normal.z > 0.999
        face.material_index = top_slot if (is_top and top_slot is not None) else 0
        if is_top:
            for loop in face.loops:
                co = loop.vert.co
                loop[uv_layer].uv = ((co.x - min_x) / size_x, (co.y - min_y) / size_y)

    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    mesh.update()

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def cylinder(name, radius, height, center, material, segments=20):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments,
                          radius1=radius, radius2=radius, depth=height)
    for v in bm.verts:
        v.co += Vector(center)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_calculator(mats):
    body = rounded_slab("calculator_body", BODY_W, BODY_H, FEET_H, BODY_T, BODY_R, 4,
                        [mats["body"]])

    inset_x = BODY_W / 2 - 0.012
    inset_y = BODY_H / 2 - 0.012
    for i, (sx, sy) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)], start=1):
        cylinder(f"foot_{i}", 0.005, FEET_H, (sx * inset_x, sy * inset_y, FEET_H / 2),
                 mats["feet"])

    top = FEET_H + BODY_T

    solar_y = BODY_H / 2 - 0.014 - SOLAR_H / 2
    rounded_slab("solar_panel", SOLAR_W, SOLAR_H, top, 0.002, 0.001, 2,
                 [mats["solar"]], center_xy=(0.0, solar_y))

    screen_y = BODY_H / 2 - 0.014 - SOLAR_H - 0.008 - SCREEN_H / 2
    rounded_slab("lcd_screen", SCREEN_W, SCREEN_H, top, SCREEN_T, 0.0015, 2,
                 [mats["lcd_frame"], mats["lcd_display"]], top_slot=1,
                 center_xy=(0.0, screen_y))

    keys_top = screen_y - SCREEN_H / 2 - 0.014
    key_base = top - 0.003
    for row, names in enumerate(KEY_LAYOUT):
        for col, name in enumerate(names):
            cx = (col - 1.5) * KEY_PITCH
            cy = keys_top - KEY_SIZE / 2 - row * KEY_PITCH
            category = KEY_CATEGORY.get(name, "digit")
            body_mat = mats["key_" + category]
            rounded_slab(name, KEY_SIZE, KEY_SIZE, key_base, KEY_H, KEY_R, 3,
                         [body_mat, mats["key_label"]], top_slot=1,
                         center_xy=(cx, cy))


def export_glb(path):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=os.path.abspath(path),
        export_format='GLB',
        use_selection=False,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_normals=True,
        export_texcoords=True,
        export_cameras=False,
        export_lights=False,
    )


def output_path():
    argv = sys.argv
    if "--" in argv:
        idx = argv.index("--")
        if idx + 1 < len(argv):
            return argv[idx + 1]
    project = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    return os.path.join(project, "models", "calculator.glb")


def main():
    reset_scene()
    mats = build_materials()
    build_calculator(mats)
    out = output_path()
    export_glb(out)
    print(f"[calculator] GLB exportado em: {os.path.abspath(out)}")
    print(f"[calculator] objetos: {len(bpy.data.objects)} | materiais: {len(bpy.data.materials)}")


if __name__ == "__main__":
    main()
