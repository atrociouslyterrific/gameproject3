--!nolint
-- GunMesh: the original game's sculpted firearms, built at runtime from packed data (GunData, written by
-- tools/pack_weapons.py) with EditableMesh and EditableImage, so they need no uploaded asset. Building starts when the
-- client loads and goes on in the background; until a gun is ready — or if the engine refuses any of it — Weapons draws
-- that gun from boxes as before.
-- A gun's parts are made in the kit's own axes (X to the right, Y up, -Z down the barrel) in the web game's weapon units,
-- each centred on its own box: `size` and `centre` say how big that box is and where it sits.
local GM = { ready = {}, failed = nil }
local data_tex = 256
local B64 = {}
do
	local abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
	for i = 1, 64 do B64[string.byte(abc, i)] = i - 1 end
end
local function decode(s, n) -- base64 text to a buffer of n bytes
	local out = buffer.create(n + 3)
	local o = 0
	for i = 1, #s, 4 do
		local a, b, c, d = string.byte(s, i, i + 3)
		local v = B64[a] * 262144 + B64[b] * 4096 + (B64[c] or 0) * 64 + (B64[d] or 0)
		buffer.writeu8(out, o, v // 65536); buffer.writeu8(out, o + 1, (v // 256) % 256); buffer.writeu8(out, o + 2, v % 256)
		o += 3
	end
	return out
end

local function build(AssetService, data, name, info)
	local text = {}
	for i = 1, info.chunks do text[i] = require(data[name .. "_" .. i]) end
	local buf = decode(table.concat(text), info.bytes)
	text = nil
	-- the colour map, shared by every part of the gun
	local T = data_tex
	local img = AssetService:CreateEditableImage({ Size = Vector2.new(T, T) })
	local px = buffer.create(T * T * 4)
	for i = 0, T * T - 1 do
		local at = info.texAt + i * 3
		buffer.writeu8(px, i * 4, buffer.readu8(buf, at)); buffer.writeu8(px, i * 4 + 1, buffer.readu8(buf, at + 1))
		buffer.writeu8(px, i * 4 + 2, buffer.readu8(buf, at + 2)); buffer.writeu8(px, i * 4 + 3, 255)
	end
	img:WritePixelsBuffer(Vector2.new(0, 0), Vector2.new(T, T), px)
	local parts = {}
	for _, L in info.parts do
		local b = L.box
		local nv, at = L.nv, L.at
		local nAt, uAt = at + nv * 6, at + nv * 9
		local iAt = uAt + nv * 4
		local em = AssetService:CreateEditableMesh()
		local vs, ns, us = table.create(nv), table.create(nv), table.create(nv)
		for i = 0, nv - 1 do
			local x = (buffer.readu16(buf, at + i * 6) / 65535 - 0.5) * b[4]
			local y = (buffer.readu16(buf, at + i * 6 + 2) / 65535 - 0.5) * b[5]
			local z = (buffer.readu16(buf, at + i * 6 + 4) / 65535 - 0.5) * b[6]
			vs[i + 1] = em:AddVertex(Vector3.new(z, y, -x))
			local n = Vector3.new(buffer.readi8(buf, nAt + i * 3 + 2), buffer.readi8(buf, nAt + i * 3 + 1), -buffer.readi8(buf, nAt + i * 3))
			ns[i + 1] = em:AddNormal(n.Magnitude > 0 and n.Unit or Vector3.new(0, 1, 0))
			us[i + 1] = em:AddUV(Vector2.new(buffer.readu16(buf, uAt + i * 4) / 65535, buffer.readu16(buf, uAt + i * 4 + 2) / 65535))
		end
		for f = 0, L.ni // 3 - 1 do
			local i0 = buffer.readu16(buf, iAt + f * 6) + 1
			local i1 = buffer.readu16(buf, iAt + f * 6 + 2) + 1
			local i2 = buffer.readu16(buf, iAt + f * 6 + 4) + 1
			if i0 ~= i1 and i1 ~= i2 and i0 ~= i2 then
				local face = em:AddTriangle(vs[i0], vs[i1], vs[i2])
				em:SetFaceNormals(face, { ns[i0], ns[i1], ns[i2] })
				em:SetFaceUVs(face, { us[i0], us[i1], us[i2] })
			end
		end
		local mp = AssetService:CreateMeshPartAsync(Content.fromObject(em))
		mp.TextureContent = Content.fromObject(img)
		mp.Anchored = true; mp.CanCollide = false; mp.CanQuery = false; mp.CanTouch = false; mp.CastShadow = false
		mp.Material = Enum.Material.SmoothPlastic; mp.Color = Color3.new(1, 1, 1); mp.Name = L.name
		parts[#parts + 1] = { name = L.name, template = mp,
			size = Vector3.new(b[6], b[5], b[4]), centre = Vector3.new(b[3] + b[6] / 2, b[2] + b[5] / 2, -(b[1] + b[4] / 2)) }
		task.wait()
	end
	return parts
end

-- Start building every gun. Safe to call anywhere: if the data or the engine's mesh API is missing, nothing happens.
function GM.start()
	task.spawn(function()
		local ok, err = pcall(function()
			local AssetService = game:GetService("AssetService")
			local folder = script.Parent:FindFirstChild("GunData")
			if not folder then error("no GunData") end
			local info = require(folder)
			data_tex = info.tex
			for _, name in { "pistol", "smg", "shotgun", "rifle" } do
				if info[name] then GM.ready[name] = build(AssetService, folder, name, info[name]) end
			end
		end)
		if not ok then GM.failed = tostring(err); if warn then warn("[Tsubaki] gun models not built, using the block guns: " .. GM.failed) end end
	end)
end
return GM
