"""Asset-only export. Run in background Blender; NEVER saves the source .blend.

blender --background --factory-startup --disable-autoexec <map.blend> --python tools/prepare-minimap.py
The original scene geometry stays intact; materials/camera/light are export-only.
"""
import bpy
import hashlib
import json
import math
import sys
from pathlib import Path
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'minimap'
OUT.mkdir(parents=True, exist_ok=True)
source = Path(bpy.data.filepath)
source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
scene = bpy.context.scene

# Capture ALL road-bearing objects, not just the object called Roads. Export
# projected triangles as well as world coordinates for independent path checks.
geometry = []
points = []
depsgraph = bpy.context.evaluated_depsgraph_get()
for obj in scene.objects:
    if obj.type != 'MESH' or obj.hide_render:
        continue
    evaluated = obj.evaluated_get(depsgraph)
    mesh = evaluated.to_mesh()
    mesh.calc_loop_triangles()
    vertices = [list(obj.matrix_world @ v.co) for v in mesh.vertices]
    points.extend(vertices)
    triangles = []
    for tri in mesh.loop_triangles:
        material = mesh.materials[tri.material_index]
        triangles.append({'vertices': list(tri.vertices), 'material': material.name if material else ''})
    faces = [{'vertices': list(p.vertices), 'material': mesh.materials[p.material_index].name
              if mesh.materials[p.material_index] else ''} for p in mesh.polygons]
    geometry.append({'name': obj.name, 'vertices': vertices, 'triangles': triangles, 'faces': faces,
                     'building': obj.name.startswith('Budilings')})
    evaluated.to_mesh_clear()

# Muted ochre, olive and umber; no changes are written to the source materials.
palette = {'Road': '#ad9d80', 'BG': '#514638', 'green': '#515d3e',
           'Material': '#8b7359', 'Material.001': '#655b42',
           'Material.002': '#63543f', 'Material.003': '#8b7359',
           'Material.004': '#494234'}
def linear(hex_color):
    values = [int(hex_color[i:i+2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in values) + (1,)

for material in bpy.data.materials:
    color = linear(palette.get(material.name, '#8b7359'))
    material.use_nodes = True
    nodes = material.node_tree.nodes
    nodes.clear()
    shader = nodes.new('ShaderNodeBsdfPrincipled')
    shader.inputs['Base Color'].default_value = color
    shader.inputs['Roughness'].default_value = 1
    surface = nodes.new('ShaderNodeOutputMaterial')
    material.node_tree.links.new(shader.outputs['BSDF'], surface.inputs['Surface'])
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 18
    noise.inputs['Detail'].default_value = 2
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = tuple(c * .94 for c in color[:3]) + (1,)
    ramp.color_ramp.elements[1].color = tuple(min(1, c * 1.04) for c in color[:3]) + (1,)
    material.node_tree.links.new(noise.outputs['Fac'], ramp.inputs[0])
    material.node_tree.links.new(ramp.outputs['Color'], shader.inputs['Base Color'])

scene.world = bpy.data.worlds.new('MinimapPreviewWorld')
scene.world.use_nodes = True
background = next(n for n in scene.world.node_tree.nodes if n.type == 'BACKGROUND')
background.inputs['Color'].default_value = (.32, .28, .22, 1)
background.inputs['Strength'].default_value = .8
for obj in scene.objects:
    if obj.type == 'LIGHT':
        obj.hide_render = True
sun = bpy.data.objects.new('MinimapPreviewSun', bpy.data.lights.new('MinimapPreviewSun', 'SUN'))
scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(12), math.radians(-18), math.radians(-25))
sun.data.energy = 1.7
sun.data.angle = math.radians(18)

minimum = [min(p[i] for p in points) for i in range(2)]
maximum = [max(p[i] for p in points) for i in range(2)]
center = [(a + b) / 2 for a, b in zip(minimum, maximum)]
camera = bpy.data.objects.new('MinimapPreviewCamera', bpy.data.cameras.new('MinimapPreviewCamera'))
scene.collection.objects.link(camera)
camera.location = (*center, 650)
camera.rotation_euler = (0, 0, 0)
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 570
scene.camera = camera
scene.render.resolution_x = 1200
scene.render.resolution_y = 1600
scene.render.resolution_percentage = 100
bpy.context.view_layer.update()
uvs = [world_to_camera_view(scene, camera, Vector(p)) for p in points]
factor = max(max(abs(uv.x - .5), abs(uv.y - .5)) for uv in uvs) / .445
camera.data.ortho_scale *= factor
bpy.context.view_layer.update()
origin = world_to_camera_view(scene, camera, Vector((*center, 0)))
dx = world_to_camera_view(scene, camera, Vector((center[0] + 1, center[1], 0))).x - origin.x
dy = world_to_camera_view(scene, camera, Vector((center[0], center[1] + 1, 0))).y - origin.y
width, height = 1 / dx, 1 / dy
projection = {'width': 1200, 'height': 1600, 'worldBounds': {
    'left': center[0] - width / 2, 'right': center[0] + width / 2,
    'top': center[1] + height / 2, 'bottom': center[1] - height / 2},
    'normalizedOrigin': 'top-left', 'imageRight': '+X', 'imageUp': '+Y',
    'note': 'Uncalibrated model coordinates; not authoritative gameplay metres.'}

# A backdrop under the original model avoids empty black export margins.
bpy.ops.mesh.primitive_plane_add(size=2000, location=(*center, min(p[2] for p in points) - 2))
backdrop = bpy.context.object
backdrop.name = 'MinimapPreviewBackdrop'
mat = bpy.data.materials.new('MinimapPreviewBackdrop')
mat.use_nodes = True
shader = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
shader.inputs['Base Color'].default_value = linear('#383128')
shader.inputs['Roughness'].default_value = 1
backdrop.data.materials.append(mat)

metadata = {'schemaVersion': 1, 'source': source.name, 'sourceSha256': source_hash,
            'blender': bpy.app.version_string, 'projection': projection, 'objects': geometry,
            'status': 'draft-route-layout-review',
            'note': 'Geometry unchanged. Export-only materials, backdrop, camera and lighting; source not saved.'}
(OUT / 'source.json').write_text(json.dumps(metadata, indent=2) + '\n', encoding='utf-8')
scene.render.engine = 'CYCLES'
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.compression = 80
scene.render.film_transparent = False
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.view_settings.exposure = 0
scene.render.filepath = str(OUT / 'map-overhead.png')
if '--metadata-only' not in sys.argv:
    bpy.ops.render.render(write_still=True)
assert hashlib.sha256(source.read_bytes()).hexdigest() == source_hash, 'Original Blender file changed'
print('EXPORTED', scene.render.filepath, 'SOURCE_UNCHANGED', source_hash)
