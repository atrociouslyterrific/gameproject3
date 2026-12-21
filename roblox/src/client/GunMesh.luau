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

local function build(AssetService, data, name, info, pass)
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
	-- The engine allows only a few editable meshes at once, far fewer than the guns have parts: so a gun's body, slide and
	-- magazine are made as one mesh (first, for every gun), and only what must stand apart, a silencer or a pump, as another.
	local parts = {}
	local groups = { {} }
	for _, L in info.parts do
		if L.name == "sil" or L.name == "pump" then groups[#groups + 1] = { L } else table.insert(groups[1], L) end
	end
	for gi, grp in groups do
		if (gi == 1) == (pass == 1) and #grp > 0 then
			local em = AssetService:CreateEditableMesh()
			for _ = 1, (gi == 1 and 12 or 2) do
				if em then break end
				task.wait(0.25); em = AssetService:CreateEditableMesh()
			end
			if not em then error("no editable mesh to be had") end
			-- the box round all of them, in the part's own axes (x across, y up, z along)
			local lo, hi = Vector3.new(1e9, 1e9, 1e9), Vector3.new(-1e9, -1e9, -1e9)
			for _, L in grp do
				local b = L.box
				local c, h = Vector3.new(b[3] + b[6] / 2, b[2] + b[5] / 2, -(b[1] + b[4] / 2)), Vector3.new(b[6], b[5], b[4]) / 2
				lo = lo:Min(c - h); hi = hi:Max(c + h)
			end
			local centre, size = (lo + hi) / 2, hi - lo
			for _, L in grp do
				local b = L.box
				local off = Vector3.new(b[3] + b[6] / 2, b[2] + b[5] / 2, -(b[1] + b[4] / 2)) - centre
				local nv, at = L.nv, L.at
				local nAt, uAt = at + nv * 6, at + nv * 9
				local iAt = uAt + nv * 4
				local vs, ns, us = table.create(nv), table.create(nv), table.create(nv)
				for i = 0, nv - 1 do
					local x = (buffer.readu16(buf, at + i * 6) / 65535 - 0.5) * b[4]
					local y = (buffer.readu16(buf, at + i * 6 + 2) / 65535 - 0.5) * b[5]
					local z = (buffer.readu16(buf, at + i * 6 + 4) / 65535 - 0.5) * b[6]
					vs[i + 1] = em:AddVertex(Vector3.new(z, y, -x) + off)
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
			end
			local mp = AssetService:CreateMeshPartAsync(Content.fromObject(em))
			mp.TextureContent = Content.fromObject(img)
			mp.Anchored = true; mp.CanCollide = false; mp.CanQuery = false; mp.CanTouch = false; mp.CastShadow = false
			local name = gi == 1 and "body" or grp[1].name
			mp.Material = Enum.Material.Metal; mp.Color = Color3.new(0.5, 0.52, 0.58); mp.Name = name -- (the colour map is pale, lit for the original's shader: tinted down to gunmetal)
			parts[#parts + 1] = { name = name, template = mp, size = size, centre = centre }
			task.wait()
		end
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
			for pass = 1, 2 do
				for _, name in { "pistol", "smg", "shotgun", "rifle" } do
					if info[name] and (pass == 1 or GM.ready[name]) then -- (one gun failing leaves the others alone)
						local good, res = pcall(build, AssetService, folder, name, info[name], pass)
						if good and pass == 1 then GM.ready[name] = res
						elseif good then for _, m in res do table.insert(GM.ready[name], m) end
						else GM.failed = tostring(res); if warn then warn("[Tsubaki] " .. name .. (pass == 1 and " model not built, using the block gun: " or " is without its silencer or pump: ") .. GM.failed) end end
					end
				end
			end
		end)
		if not ok then GM.failed = tostring(err); if warn then warn("[Tsubaki] gun models not built, using the block guns: " .. GM.failed) end end
	end)
end
return GM
