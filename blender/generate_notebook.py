
import bpy
import bmesh
import math
import os
import sys

NB_W = 0.365
NB_D = 0.25
COVER_T = 0.003
PAGE_T = 0.005
SPINE_GAP = 0.004
COVER_MARGIN = 0.006
SPIRAL_COUNT = 16
SPIRAL_RADIUS = 0.0105
SPIRAL_WIRE = 0.0011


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
        "cover": make_material("notebook_cover", (0.12, 0.17, 0.30, 1.0), roughness=0.55),
        "page_edge": make_material("page_edge", (0.93, 0.93, 0.90, 1.0), roughness=0.8),
        "page_paper": make_material("page_paper", (1.0, 1.0, 1.0, 1.0), roughness=0.75),
        "spiral": make_material("spiral_metal", (0.10, 0.11, 0.13, 1.0), roughness=0.3, metallic=0.9),
    }


def slab(name, size_x, size_y, z0, height, radius, segments, materials, top_slot=None,
         center_xy=(0.0, 0.0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * size_x + center_xy[0]
        v.co.y = v.co.y * size_y + center_xy[1]
        v.co.z = (v.co.z + 0.5) * height + z0
    if radius > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=radius, offset_type='OFFSET',
                        segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True)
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
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def build_notebook(mats):
    slab("notebook_cover", NB_W, NB_D, 0.0, COVER_T, 0.002, 2, [mats["cover"]])

    page_w = (NB_W - SPINE_GAP) / 2 - COVER_MARGIN
    page_d = NB_D - 2 * COVER_MARGIN
    page_z = COVER_T
    offset = SPINE_GAP / 2 + page_w / 2
    slab("page_left", page_w, page_d, page_z, PAGE_T, 0.0005, 1,
         [mats["page_edge"], mats["page_paper"]], top_slot=1, center_xy=(-offset, 0.0))
    slab("page_right", page_w, page_d, page_z, PAGE_T, 0.0005, 1,
         [mats["page_edge"], mats["page_paper"]], top_slot=1, center_xy=(offset, 0.0))

    top = COVER_T + PAGE_T
    step = (NB_D - 2 * COVER_MARGIN) / (SPIRAL_COUNT - 1)
    for i in range(SPIRAL_COUNT):
        y = -(NB_D - 2 * COVER_MARGIN) / 2 + i * step
        bpy.ops.mesh.primitive_torus_add(
            major_radius=SPIRAL_RADIUS,
            minor_radius=SPIRAL_WIRE,
            major_segments=24,
            minor_segments=8,
            location=(0.0, y, top),
            rotation=(math.pi / 2, 0.0, 0.0),
        )
        ring = bpy.context.active_object
        ring.name = f"spiral_ring_{i + 1:02d}"
        ring.data.materials.append(mats["spiral"])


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
    return os.path.join(project, "models", "notebook.glb")


def main():
    reset_scene()
    mats = build_materials()
    build_notebook(mats)
    out = output_path()
    export_glb(out)
    print(f"[notebook] GLB exportado em: {os.path.abspath(out)}")


if __name__ == "__main__":
    main()
