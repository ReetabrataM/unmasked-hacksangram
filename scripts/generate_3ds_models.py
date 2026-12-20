"""
Generates stylized Nintendo 3DS-style low-poly GLB assets for UNMASKED: Blackwood Manor.
Run with:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/generate_3ds_models.py
"""
import math
import os
import bpy

OUT_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "client", "public", "models")
)
os.makedirs(OUT_DIR, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, color, roughness=0.55, metallic=0.0, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (*emission, 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat


def set_smooth(obj):
    if obj.type != "MESH":
        return
    for p in obj.data.polygons:
        p.use_smooth = True


def add_mesh_mat(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    set_smooth(obj)
    return obj


def export_glb(filename):
    path = os.path.join(OUT_DIR, filename)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
    )
    print(f"[blender] Exported {path}")


def build_guest(silhouette="coat"):
    reset_scene()
    coat_mat = make_mat("CoatMat", (0.48, 0.11, 0.17), roughness=0.65)
    trim_mat = make_mat("TrimMat", (0.85, 0.7, 0.42), roughness=0.32, metallic=0.65)
    dark_mat = make_mat("DarkMat", (0.12, 0.1, 0.14), roughness=0.72)
    head_mat = make_mat("HeadMat", (0.2, 0.16, 0.22), roughness=0.68)
    glove_mat = make_mat("GloveMat", (0.94, 0.9, 0.84), roughness=0.5)

    # Charming 3DS chibi-Victorian proportions (~1.45 units tall)
    if silhouette == "coat":
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.28, depth=0.62, location=(0, 0, 0.56))
        body = add_mesh_mat(bpy.context.active_object, coat_mat)
        body.name = "BodyCoat"
        # Flared coat skirt
        bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.36, radius2=0.25, depth=0.34, location=(0, 0, 0.26))
        skirt = add_mesh_mat(bpy.context.active_object, coat_mat)
        skirt.name = "CoatSkirt"
        # Collar trim
        bpy.ops.mesh.primitive_torus_add(major_radius=0.22, minor_radius=0.045, location=(0, 0, 0.85))
        collar = add_mesh_mat(bpy.context.active_object, trim_mat)
        collar.name = "TrimCollar"
        # Buttons
        for bz in (0.44, 0.58, 0.72):
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.032, location=(0, 0.27, bz))
            b = add_mesh_mat(bpy.context.active_object, trim_mat)
            b.name = f"TrimBtn_{bz:.2f}"
    else:
        # Flowing masquerade gown
        bpy.ops.mesh.primitive_cone_add(vertices=14, radius1=0.46, radius2=0.2, depth=0.82, location=(0, 0, 0.42))
        gown = add_mesh_mat(bpy.context.active_object, coat_mat)
        gown.name = "BodyGown"
        # Bodice collar
        bpy.ops.mesh.primitive_torus_add(major_radius=0.2, minor_radius=0.042, location=(0, 0, 0.83))
        collar = add_mesh_mat(bpy.context.active_object, trim_mat)
        collar.name = "TrimCollar"
        # Waist sash
        bpy.ops.mesh.primitive_torus_add(major_radius=0.26, minor_radius=0.03, location=(0, 0, 0.64))
        sash = add_mesh_mat(bpy.context.active_object, trim_mat)
        sash.name = "TrimSash"

    # Boots / Legs
    for side, sx in (("Left", -0.12), ("Right", 0.12)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.075, depth=0.22, location=(sx, 0.02, 0.11))
        leg = add_mesh_mat(bpy.context.active_object, dark_mat)
        leg.name = f"{side}Leg"

    # Arms + gloved hands
    for side, sx in (("Left", -0.31), ("Right", 0.31)):
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.07, depth=0.38, location=(sx, 0.0, 0.62))
        arm = add_mesh_mat(bpy.context.active_object, coat_mat)
        arm.name = f"{side}Arm"
        arm.rotation_euler = (0, 0.22 if sx > 0 else -0.22, 0)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.068, location=(sx * 1.12, 0.03, 0.42))
        hand = add_mesh_mat(bpy.context.active_object, glove_mat)
        hand.name = f"{side}Hand"

    # Stylized oversized 3DS head
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=12, radius=0.28, location=(0, 0.0, 1.12))
    head = add_mesh_mat(bpy.context.active_object, head_mat)
    head.name = "HeadMesh"
    head.scale = (1.0, 0.94, 1.04)

    export_glb(f"guest_{silhouette}.glb")


def build_mask(mask_type):
    reset_scene()
    mask_mat = make_mat("MaskMat", (0.95, 0.91, 0.85), roughness=0.35, metallic=0.1)
    trim_mat = make_mat("TrimMat", (0.85, 0.7, 0.42), roughness=0.3, metallic=0.7)
    accent_mat = make_mat("AccentMat", (0.76, 0.22, 0.3), roughness=0.45)
    eye_mat = make_mat("EyeMat", (0.06, 0.05, 0.09), roughness=0.2)

    # Positioned forward on guest head (+Y in Blender Z-up -> +Z in glTF Y-up)
    base_y = 0.255
    base_z = 1.12

    # Shared base plate
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, base_y, base_z))
    plate = add_mesh_mat(bpy.context.active_object, mask_mat)
    plate.scale = (0.42, 0.1, 0.22)
    plate.name = "MaskPlate"
    bpy.ops.object.modifier_add(type="BEVEL")
    plate.modifiers["Bevel"].width = 0.18
    plate.modifiers["Bevel"].segments = 2

    # Eyes
    for ex in (-0.095, 0.095):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.042, location=(ex, base_y + 0.055, base_z + 0.015))
        eye = add_mesh_mat(bpy.context.active_object, eye_mat)
        eye.scale = (1.1, 0.45, 0.75)

    if mask_type == "domino":
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, base_y + 0.01, base_z + 0.1))
        bar = add_mesh_mat(bpy.context.active_object, trim_mat)
        bar.scale = (0.44, 0.08, 0.04)
    elif mask_type == "fox":
        for sx in (-0.13, 0.13):
            bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.085, radius2=0.01, depth=0.2, location=(sx, base_y, base_z + 0.19))
            add_mesh_mat(bpy.context.active_object, mask_mat)
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.09, radius2=0.01, depth=0.14, location=(0, base_y + 0.07, base_z - 0.1), rotation=(math.radians(110), 0, 0))
        add_mesh_mat(bpy.context.active_object, accent_mat)
    elif mask_type == "owl":
        for ex in (-0.1, 0.1):
            bpy.ops.mesh.primitive_torus_add(major_radius=0.072, minor_radius=0.018, location=(ex, base_y + 0.05, base_z + 0.015), rotation=(math.radians(90), 0, 0))
            add_mesh_mat(bpy.context.active_object, trim_mat)
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.045, radius2=0.008, depth=0.11, location=(0, base_y + 0.08, base_z - 0.05), rotation=(math.radians(110), 0, 0))
        add_mesh_mat(bpy.context.active_object, trim_mat)
    elif mask_type == "moth":
        for sx in (-0.18, 0.18):
            bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.025, radius2=0.006, depth=0.24, location=(sx * 0.7, base_y + 0.01, base_z + 0.2), rotation=(0, math.radians(-22 if sx > 0 else 22), 0))
            add_mesh_mat(bpy.context.active_object, trim_mat)
            bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=6, radius=0.09, location=(sx, base_y, base_z + 0.02))
            w = add_mesh_mat(bpy.context.active_object, accent_mat)
            w.scale = (1.1, 0.35, 0.75)
    elif mask_type == "crescent":
        bpy.ops.mesh.primitive_torus_add(major_radius=0.08, minor_radius=0.018, location=(0, base_y + 0.02, base_z + 0.19), rotation=(math.radians(90), 0, 0))
        add_mesh_mat(bpy.context.active_object, trim_mat)
    elif mask_type == "harlequin":
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.105, base_y + 0.02, base_z))
        half = add_mesh_mat(bpy.context.active_object, accent_mat)
        half.scale = (0.21, 0.1, 0.22)
        for sx in (-0.12, 0.12):
            bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.07, radius2=0.01, depth=0.16, location=(sx, base_y, base_z + 0.18), rotation=(0, math.radians(15 if sx > 0 else -15), 0))
            add_mesh_mat(bpy.context.active_object, trim_mat)
    elif mask_type == "beak":
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.08, radius2=0.015, depth=0.32, location=(0, base_y + 0.16, base_z - 0.03), rotation=(math.radians(-100), 0, 0))
        add_mesh_mat(bpy.context.active_object, trim_mat)
    elif mask_type == "stag":
        for side in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.022, depth=0.34, location=(side * 0.19, base_y - 0.02, base_z + 0.26), rotation=(0, side * 0.48, 0))
            add_mesh_mat(bpy.context.active_object, trim_mat)
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.016, depth=0.18, location=(side * 0.3, base_y - 0.02, base_z + 0.34), rotation=(0, side * 1.15, 0))
            add_mesh_mat(bpy.context.active_object, trim_mat)

    export_glb(f"mask_{mask_type}.glb")


def build_accessory(acc_type):
    reset_scene()
    hat_mat = make_mat("HatMat", (0.12, 0.1, 0.16), roughness=0.58)
    trim_mat = make_mat("TrimMat", (0.85, 0.7, 0.42), roughness=0.3, metallic=0.7)
    accent_mat = make_mat("AccentMat", (0.78, 0.2, 0.32), roughness=0.42)
    leaf_mat = make_mat("LeafMat", (0.2, 0.56, 0.38), roughness=0.55)

    if acc_type == "tophat":
        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.34, depth=0.04, location=(0, 0, 1.38))
        add_mesh_mat(bpy.context.active_object, hat_mat)
        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.22, depth=0.34, location=(0, 0, 1.56))
        add_mesh_mat(bpy.context.active_object, hat_mat)
        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.228, depth=0.06, location=(0, 0, 1.43))
        add_mesh_mat(bpy.context.active_object, trim_mat)
    elif acc_type == "feather":
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.075, radius2=0.012, depth=0.42, location=(0.24, 0.14, 1.38), rotation=(0.2, 0.45, 0))
        add_mesh_mat(bpy.context.active_object, accent_mat)
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=0.04, radius2=0.01, depth=0.32, location=(0.28, 0.14, 1.42), rotation=(0.25, 0.58, 0))
        add_mesh_mat(bpy.context.active_object, trim_mat)
    elif acc_type == "rose":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=0.07, location=(0.16, 0.25, 0.74))
        add_mesh_mat(bpy.context.active_object, accent_mat)
        bpy.ops.mesh.primitive_cube_add(size=0.06, location=(0.19, 0.25, 0.69))
        l = add_mesh_mat(bpy.context.active_object, leaf_mat)
        l.scale = (1.4, 0.4, 0.8)

    export_glb(f"acc_{acc_type}.glb")


def build_bell():
    reset_scene()
    wood = make_mat("Wood", (0.24, 0.14, 0.13), roughness=0.58)
    brass = make_mat("Brass", (0.9, 0.72, 0.34), roughness=0.26, metallic=0.88)
    glow = make_mat("Glow", (1.0, 0.88, 0.55), roughness=0.2, emission=(1.0, 0.78, 0.32), emission_strength=1.4)
    velvet = make_mat("Velvet", (0.48, 0.1, 0.18), roughness=0.72)

    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.95, depth=0.24, location=(0, 0, 0.12))
    add_mesh_mat(bpy.context.active_object, wood)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.78, depth=0.08, location=(0, 0, 0.26))
    add_mesh_mat(bpy.context.active_object, velvet)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.58, depth=0.45, location=(0, 0, 0.5))
    add_mesh_mat(bpy.context.active_object, wood)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.58, minor_radius=0.045, location=(0, 0, 0.74))
    add_mesh_mat(bpy.context.active_object, brass)
    # Ornate dome bell
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.52, radius2=0.16, depth=0.68, location=(0, 0, 1.08))
    add_mesh_mat(bpy.context.active_object, brass)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.15, location=(0, 0, 1.46))
    add_mesh_mat(bpy.context.active_object, glow)

    export_glb("prop_bell.glb")


def build_bookshelf():
    reset_scene()
    wood = make_mat("ShelfWood", (0.24, 0.14, 0.1), roughness=0.62)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.9))
    frame = add_mesh_mat(bpy.context.active_object, wood)
    frame.scale = (2.2, 0.65, 1.8)
    book_colors = [
        (0.6, 0.18, 0.22),
        (0.18, 0.38, 0.32),
        (0.24, 0.32, 0.58),
        (0.68, 0.5, 0.2),
        (0.42, 0.2, 0.46),
    ]
    mats = [make_mat(f"Book{i}", c, roughness=0.55) for i, c in enumerate(book_colors)]
    idx = 0
    for row_z in (0.48, 0.92, 1.36):
        for col_x in (-0.82, -0.54, -0.26, 0.02, 0.3, 0.58, 0.82):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(col_x, 0.24, row_z))
            b = add_mesh_mat(bpy.context.active_object, mats[idx % len(mats)])
            b.scale = (0.22, 0.24, 0.32 + (idx % 2) * 0.05)
            idx += 1

    export_glb("prop_bookshelf.glb")


def build_candelabra():
    reset_scene()
    brass = make_mat("Brass", (0.88, 0.7, 0.34), roughness=0.28, metallic=0.85)
    wax = make_mat("Wax", (0.96, 0.92, 0.82), roughness=0.65)
    flame = make_mat("Flame", (1.0, 0.75, 0.25), emission=(1.0, 0.72, 0.22), emission_strength=3.2)

    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.24, depth=0.1, location=(0, 0, 0.05))
    add_mesh_mat(bpy.context.active_object, brass)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.05, depth=1.0, location=(0, 0, 0.55))
    add_mesh_mat(bpy.context.active_object, brass)
    for cx in (-0.28, 0.0, 0.28):
        if cx != 0:
            bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.028, depth=0.28, location=(cx / 2, 0, 0.9), rotation=(0, math.radians(82), 0))
            add_mesh_mat(bpy.context.active_object, brass)
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.045, depth=0.24, location=(cx, 0, 1.06 if cx != 0 else 1.16))
        add_mesh_mat(bpy.context.active_object, wax)
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.04, radius2=0.008, depth=0.12, location=(cx, 0, 1.24 if cx != 0 else 1.34))
        add_mesh_mat(bpy.context.active_object, flame)

    export_glb("prop_candelabra.glb")


def build_barrel():
    reset_scene()
    oak = make_mat("Oak", (0.34, 0.2, 0.13), roughness=0.72)
    iron = make_mat("Iron", (0.16, 0.16, 0.2), roughness=0.45, metallic=0.8)
    bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=0.42, depth=0.92, location=(0, 0, 0.46))
    add_mesh_mat(bpy.context.active_object, oak)
    for hz in (0.2, 0.72):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.425, minor_radius=0.026, location=(0, 0, hz))
        add_mesh_mat(bpy.context.active_object, iron)
    export_glb("prop_barrel.glb")


def build_plant():
    reset_scene()
    pot = make_mat("Pot", (0.42, 0.24, 0.18), roughness=0.68)
    leaf = make_mat("Leaf", (0.18, 0.48, 0.34), roughness=0.55)
    leaf_hi = make_mat("LeafHi", (0.28, 0.62, 0.44), roughness=0.52)
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=0.28, radius2=0.38, depth=0.48, location=(0, 0, 0.24))
    add_mesh_mat(bpy.context.active_object, pot)
    for i in range(7):
        angle = (i / 7) * math.pi * 2
        bpy.ops.mesh.primitive_cone_add(
            vertices=6,
            radius1=0.14,
            radius2=0.02,
            depth=0.62,
            location=(math.cos(angle) * 0.2, math.sin(angle) * 0.2, 0.68),
            rotation=(math.sin(angle) * 0.65, -math.cos(angle) * 0.65, angle),
        )
        add_mesh_mat(bpy.context.active_object, leaf_hi if i % 2 == 0 else leaf)
    export_glb("prop_plant.glb")


def build_sofa():
    reset_scene()
    velvet = make_mat("SofaVelvet", (0.44, 0.12, 0.2), roughness=0.72)
    trim = make_mat("SofaTrim", (0.85, 0.7, 0.4), roughness=0.32, metallic=0.65)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.34))
    seat = add_mesh_mat(bpy.context.active_object, velvet)
    seat.scale = (2.1, 0.85, 0.44)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.34, 0.78))
    back = add_mesh_mat(bpy.context.active_object, velvet)
    back.scale = (2.1, 0.22, 0.56)
    for sx in (-0.98, 0.98):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(sx, 0, 0.56))
        arm = add_mesh_mat(bpy.context.active_object, trim)
        arm.scale = (0.16, 0.88, 0.38)
    export_glb("prop_sofa.glb")


def build_desk():
    reset_scene()
    wood = make_mat("DeskWood", (0.3, 0.19, 0.13), roughness=0.52)
    brass = make_mat("DeskBrass", (0.85, 0.7, 0.4), roughness=0.3, metallic=0.7)
    paper = make_mat("Paper", (0.94, 0.9, 0.8), roughness=0.78)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.72))
    top = add_mesh_mat(bpy.context.active_object, wood)
    top.scale = (2.1, 1.0, 0.12)
    for lx in (-0.88, 0.88):
        for ly in (-0.36, 0.36):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(lx, ly, 0.35))
            leg = add_mesh_mat(bpy.context.active_object, wood)
            leg.scale = (0.14, 0.14, 0.7)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-0.3, 0.05, 0.8))
    p = add_mesh_mat(bpy.context.active_object, paper)
    p.scale = (0.45, 0.34, 0.04)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.06, depth=0.14, location=(0.55, 0.1, 0.84))
    add_mesh_mat(bpy.context.active_object, brass)
    export_glb("prop_desk.glb")


def build_clock():
    reset_scene()
    wood = make_mat("ClockWood", (0.22, 0.14, 0.11), roughness=0.55)
    brass = make_mat("ClockBrass", (0.88, 0.7, 0.35), roughness=0.28, metallic=0.8)
    dial = make_mat("ClockDial", (0.96, 0.93, 0.84), roughness=0.4, emission=(0.95, 0.88, 0.7), emission_strength=0.45)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 1.05))
    body = add_mesh_mat(bpy.context.active_object, wood)
    body.scale = (0.72, 0.6, 2.1)
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.26, depth=0.08, location=(0, 0.32, 1.66), rotation=(math.radians(90), 0, 0))
    add_mesh_mat(bpy.context.active_object, dial)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.27, minor_radius=0.03, location=(0, 0.33, 1.66), rotation=(math.radians(90), 0, 0))
    add_mesh_mat(bpy.context.active_object, brass)
    export_glb("prop_clock.glb")


if __name__ == "__main__":
    build_guest("coat")
    build_guest("gown")
    for m in ("domino", "fox", "owl", "moth", "crescent", "harlequin", "beak", "stag"):
        build_mask(m)
    for a in ("tophat", "feather", "rose"):
        build_accessory(a)
    build_bell()
    build_bookshelf()
    build_candelabra()
    build_barrel()
    build_plant()
    build_sofa()
    build_desk()
    build_clock()
    print("[blender] ALL 3DS MODELS GENERATED!")
