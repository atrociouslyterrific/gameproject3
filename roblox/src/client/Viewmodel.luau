--!nolint
-- Viewmodel: first person — whatever Tsubaki holds is brought up in front of the eye, with her arms behind it
-- (js/render.js: fpHold and the first-person half of person). Places are (ahead, up, right) along the line of sight, in the
-- web game's pixels, eased from one to the next so that a weapon is raised, lowered and swung rather than jumping about.
-- On top of the hold: it lags behind a quick turn of the head, it sways with her stride and her breathing, and it kicks
-- with the spring in Camera (G.cam.rec) — back along the barrel, the muzzle up and a little aside, a roll in the hand.
--
-- The web game draws this with a narrower lens than the world (so that the gun sits low and large in the corner). There is
-- one lens here, so the same picture is made by stretching: everything is pushed out from the line of sight by
-- s = tan(world fov / 2) / tan(viewmodel fov / 2), and made that much wider and taller, which looks the same from the eye.
local Draw = require(script.Parent.Draw)
local Weapons = require(script.Parent.Weapons)
local S = Draw.S
local M = Enum.Material
local PI = math.pi
local sin, cos, sqrt, abs, min, max, clamp, exp, tan = math.sin, math.cos, math.sqrt, math.abs, math.min, math.max, math.clamp, math.exp, math.tan

return function(G, Rig)
	local HS = G.HS
	local folder = Instance.new("Folder"); folder.Name = "Viewmodel"
	local shown = false
	local V = {}
	local fpS = { R = { 5, -7, 2.5 }, g = { 1, -0.3, 0 }, up = 0, id = nil, far = 200 / HS, sy = 0, sp = 0, roll = 0 } -- (far: how far off the spot the barrel is pointed at is)
	local kits = {}
	local arms = nil
	local function mix(a, b, t) return { a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t } end
	local function makeArms(fit)
		local function P(color, mat) return Draw.part(folder, Vector3.new(0.2, 0.2, 0.2), CFrame.new(), color, mat or M.Fabric) end
		arms = { upR = P(fit.sleeve), foR = P(fit.sleeve), haR = P(fit.skin, M.SmoothPlastic), upL = P(fit.sleeve), foL = P(fit.sleeve), haL = P(fit.skin, M.SmoothPlastic), inkR = P(Color3.new(0, 0.88, 1), M.Neon), inkL = P(Color3.new(0, 0.88, 1), M.Neon), fade = 0, left = true, ink = true }
		arms.list = { arms.upR, arms.foR, arms.haR, arms.upL, arms.foL, arms.haL }
	end
	local function kitFor(id, sil, melee)
		local key = id .. (sil and "+" or "")
		local kit = kits[key]
		if kit and not melee and Weapons.stale(kit, id) then Weapons.scrap(kit); kit = nil end
		if not kit then
			-- (a blade does not lie along the line of sight, so it cannot be stretched across it: it is simply made that much bigger)
			if melee then kit = Weapons.sword(G.WEAPONS[id].range * 0.34, HS * S * 1.3) else kit = Weapons.gun(id, sil, true, true, HS * S) end
			kits[key] = kit
		end
		for _, other in kits do if other ~= kit then Weapons.hide(other) end end
		return kit
	end
	function V.hide()
		if not shown then return end
		shown = false; folder.Parent = nil; fpS.id = nil
	end

	-- the eye, the line of sight and how far things are pushed out from it: set each frame
	local ex, eh, ey, f, u, r, s = 0, 0, 0, { 1, 0, 0 }, { 0, 1, 0 }, { 0, 0, 1 }, 1
	local function cs(a, b, c) -- a place in front of the eye, out in the world (studs)
		b *= s; c *= s
		return (ex + (f[1] * a + u[1] * b + r[1] * c) * HS) * S, (eh + (f[2] * a + u[2] * b + r[2] * c) * HS) * S, (ey + (f[3] * a + u[3] * b + r[3] * c) * HS) * S
	end
	local function cv(a, b, c) local x, y, z = cs(a, b, c); return Vector3.new(x, y, z) end
	local function dir(a, b, c) -- a direction given the same way
		b *= s; c *= s
		return Vector3.new(f[1] * a + u[1] * b + r[1] * c, f[2] * a + u[2] * b + r[2] * c, f[3] * a + u[3] * b + r[3] * c)
	end
	local function back(v) -- a point of the world (studs), as a place in front of the eye
		local x, y, z = v.X / S - ex, v.Y / S - eh, v.Z / S - ey
		return (x * f[1] + y * f[2] + z * f[3]) / HS, (x * u[1] + y * u[2] + z * u[3]) / (HS * s), (x * r[1] + y * r[2] + z * r[3]) / (HS * s)
	end
	local function limb(p, a, b, w, t) -- a part from one place to another
		local len = (b - a).Magnitude
		if len < 0.01 then len = 0.01; b = a + Vector3.new(0, 0, 0.01) end
		p.Size = Vector3.new(w, t or w, len); p.CFrame = CFrame.lookAt((a + b) / 2, b)
	end
	local UPPER, FORE = 4.0, 4.6
	-- One arm: from where the shoulder would be, below and beside the eye, to the hand at (a, b, c).
	local function arm(side, up, fo, ha, a, b, c, pF, pU, pR, ink)
		local sa, sb, sc = -0.6, -5.4, side * 3.3
		local dx, dy, dz = a - sa, b - sb, c - sc
		local d = sqrt(dx * dx + dy * dy + dz * dz)
		local over = d - (UPPER + FORE) * 0.96
		if over > 0 then sa += dx / d * over; sb += dy / d * over; sc += dz / d * over end -- where the arm would fall short, the shoulder comes forward
		local eF, eU, eR, wF, wU, wR = Rig.ik(sa, sb, sc, a, b, c, UPPER, FORE, pF, pU, pR)
		local k = HS * S * s
		local sh, el, wr = cv(sa, sb, sc), cv(eF, eU, eR), cv(wF, wU, wR)
		limb(up, sh, el, 1.4 * k); limb(fo, el, wr, 1.2 * k)
		local d2 = wr - el
		local l2 = max(0.01, d2.Magnitude)
		limb(ha, wr - d2 * (0.1 / l2), wr + d2 * (1.5 * HS * S / l2), 1.2 * k, 0.85 * k)
		if ink then limb(ink, el + d2 * 0.25, el + d2 * 0.8, 1.25 * k) end
	end

	-- Sets fpS.R (the right hand) and fpS.g (which way the weapon points), and fpS.Rk, fpS.gk and fpS.roll (the same with the
	-- kick of a shot and the lag of a turn added: what is drawn); returns where the left hand goes along the weapon, if it helps.
	local function hold(e, w, wid, aim, melee, dt, st)
		local gc = G.cam
		local zs = min(1, gc.zoom / 0.82)
		local zm = zs * zs * (3 - 2 * zs)
		local rl = (not melee and e.reloadT > 0) and sin(PI * clamp(1 - e.reloadT / w.reload, 0, 1)) or 0
		local R, g, L, fast = nil, nil, nil, 16 + 24 * zm
		fpS.up += ((aim and 1 or 0) - fpS.up) * min(1, dt * 12)
		if not melee and dt > 0 then
			local hl = max(1e-6, sqrt(f[1] * f[1] + f[3] * f[3]))
			local d = G.rayDistS(ex, ey, eh, math.atan2(f[3], f[1]), f[2] / hl, 200 * hl) / hl
			fpS.far += (clamp(d, 36, 200) / HS - fpS.far) * min(1, dt * 8)
		end
		local mz, sg = Weapons.muzzles[wid], Weapons.sights[wid]
		local function toward(Rr) local d = fpS.far - Rr[1]; return { 1, (-(Rr[2] + mz[3]) / d) * (1 - zm), (-Rr[3] / d) * (1 - zm) } end
		if melee then
			local BL = st.BL
			R = { BL.h[1] + 0.85, BL.h[2], BL.h[3] }; g = BL.d; fast = 999
			if BL.two then L = { -2.4, 0, 0 } end
		elseif wid == "pistol" then
			R = mix(mix({ 6.35, -1.96, 1.92 }, { 6.15, -1.68, 1.52 }, fpS.up), { 7.85, -sg[2], 0 }, zm); g = toward(R)
		else
			local hip = wid == "smg" and { 6.65, -1.86, 2.02 } or wid == "shotgun" and { 6.75, -1.86, 2.08 } or { 6.65, -1.98, 2.12 }
			local upR = wid == "smg" and { 6.55, -1.78, 1.72 } or wid == "shotgun" and { 6.65, -1.78, 1.78 } or { 6.55, -1.88, 1.82 }
			local adsX = wid == "smg" and 7.55 or wid == "shotgun" and 7.45 or 7.25
			R = mix(mix(hip, upR, fpS.up), { adsX, -sg[2], 0 }, zm); g = toward(R)
			local fg = Weapons.foregrip[wid]
			L = { fg[1] + Weapons.pump(wid, e.shotId == wid and G.time - e.shotAt or 9), fg[2], fg[3] }
		end
		if rl > 0 then R = { R[1], R[2] - 1.5 * rl, R[3] }; g = { g[1], g[2] + 0.45 * rl, g[3] - 0.3 * rl }; L = { 0.3, -1.5, -0.2 } end -- reloading: the muzzle comes up and the other hand goes to the magazine
		do -- her stride sways it, and when she stands still her breathing does, slowly (neither once it is up at her eye)
			local amt = min(1, st.amt)
			local still, br, loose = 1 - amt, G.time * 1.9, 1 - zm
			R = { R[1], R[2] + (sin(st.ph * 2) * 0.1 * amt + sin(br) * 0.045 * still) * loose, R[3] + (cos(st.ph) * 0.14 * amt + sin(br * 0.5 + 1) * 0.03 * still) * loose }
			if not melee then g = { g[1], g[2] + sin(br + 0.6) * 0.004 * still * loose, g[3] } end
		end
		if fpS.id ~= wid then fpS.id = wid; fpS.R = { R[1] - 1, R[2] - 4.5, R[3] + 0.6 }; fpS.g = g; fpS.ly = nil end -- a weapon just drawn comes up from below
		local k = min(1, dt * fast)
		fpS.R = mix(fpS.R, R, k); fpS.g = mix(fpS.g, g, k)
		-- what is in her hands lags behind a quick turn of the head and catches up — hardly at all down the sights
		local yaw, pitch = gc.rawYaw, -gc.rawPitch -- (the web game counts looking down as positive)
		local dy, dp = yaw - (fpS.ly or yaw), pitch - (fpS.lp or pitch)
		dy = clamp(math.atan2(sin(dy), cos(dy)), -0.25, 0.25); dp = clamp(dp, -0.25, 0.25); fpS.ly = yaw; fpS.lp = pitch
		if dt > 0 then
			local keep = exp(-dt * 11)
			fpS.sy = clamp((fpS.sy + dy) * keep, -0.07, 0.07); fpS.sp = clamp((fpS.sp + dp) * keep, -0.05, 0.05)
			if abs(fpS.sy) < 1e-5 then fpS.sy = 0 end
			if abs(fpS.sp) < 1e-5 then fpS.sp = 0 end
		end
		local lag = melee and 0.6 or 1 - 0.93 * zm
		local sy, sp = fpS.sy * lag, fpS.sp * lag
		local rc = (not melee) and gc.rec or nil
		local kz, kp, ky = rc and rc.posZ or 0, rc and rc.pitchKick or 0, rc and rc.yawKick or 0
		fpS.Rk = { fpS.R[1] - kz, fpS.R[2] + sp * 4 + kp * 0.8, fpS.R[3] - sy * 5 + ky * 0.6 }
		fpS.gk = melee and fpS.g or { fpS.g[1], fpS.g[2] + sp * 0.4 + kp, fpS.g[3] - sy * 0.5 + ky }
		fpS.roll = (rc and rc.rollKick or 0) + sy * 0.9
		return L
	end

	-- st: { wid, w, aim, melee, BL, len, amt, ph, fit, sil, veil, ink }
	function V.update(dt, p, st)
		local gc = G.cam
		if not gc or not gc.eye then return end
		if not shown then shown = true; folder.Parent = workspace end
		if not arms then makeArms(st.fit) end
		ex, eh, ey = gc.eye[1], gc.eye[2], gc.eye[3]; f = gc.f; u = gc.u; r = gc.r
		local vfov = 0.88 - gc.zoom * 0.18 + gc.rec.punch * 0.45
		s = math.floor(tan(math.rad(gc.fov) / 2) / tan(vfov / 2) * 50 + 0.5) / 50
		local wid, w, melee = st.wid, st.w, st.melee
		local L = hold(p, w, wid, st.aim, melee, dt, st)
		local Rk, gk = fpS.Rk, fpS.gk
		local T = cv(Rk[1], Rk[2], Rk[3])
		local kit = kitFor(wid, st.sil, melee)
		local cf
		if melee then
			local BL = st.BL
			cf = CFrame.lookAt(T, T + dir(gk[1], gk[2], gk[3]), dir(BL.u[1], BL.u[2], BL.u[3]))
			Weapons.place(kit, folder, cf, 1)
			Weapons.blood(kit, clamp(1 - (G.time - (p.bloodAt or -99)) / 9, 0, 1))
			G.muzzle = nil
		else
			cf = CFrame.lookAt(T, T + dir(gk[1], gk[2], gk[3]), Vector3.new(u[1], u[2], u[3])) * CFrame.Angles(0, 0, fpS.roll)
			local sa = p.shotId == wid and G.time - p.shotAt or 9
			Weapons.place(kit, folder, cf, s, Weapons.action(wid, sa, p.reloadT > 0 and clamp(1 - p.reloadT / w.reload, 0, 1) or nil, p.mag[wid] <= 0))
			Weapons.readout(kit, clamp(p.mag[wid] / w.mag, 0, 1), G.aiming == true)
			local mz = Weapons.point(kit, cf, kit.muzzle[1], kit.muzzle[2], 0)
			G.muzzle = { mz.X / S, mz.Y / S, mz.Z / S } -- (the end of the barrel as it is drawn: shots, flashes and tracers leave from here)
		end
		Weapons.fade(kit, st.veil)
		-- her arms: the right hand on the grip, the left where it helps (with a pistol it hangs at her side, out of sight)
		local col, glow = st.ink(nil, p)
		local inkOn = col ~= nil
		if inkOn and arms.inkCol ~= col then arms.inkCol = col; arms.inkR.Color = col; arms.inkL.Color = col end
		local zoom = gc.zoom
		local ha, hb, hc
		if melee then ha, hb, hc = back(Weapons.point(kit, cf, -0.9, 0, 0)) else ha, hb, hc = back(Weapons.point(kit, cf, -0.05, -0.55, 0)) end
		arm(1, arms.upR, arms.foR, arms.haR, ha - 0.5, hb - 0.25, hc + 0.1, -0.3, -0.75 - zoom, 0.9, inkOn and arms.inkR or nil)
		local left = L ~= nil
		if left then
			local la, lb, lc = back(Weapons.point(kit, cf, L[1], L[2] - 0.35, L[3]))
			arm(-1, arms.upL, arms.foL, arms.haL, la - 0.4, lb - 0.3, lc - 0.2, -0.2, -0.5 - zoom, -1, inkOn and arms.inkL or nil)
		end
		if arms.left ~= left or arms.fade ~= st.veil or arms.ink ~= inkOn then
			arms.left = left; arms.fade = st.veil; arms.ink = inkOn
			for i, q in arms.list do q.Transparency = (i > 3 and not left) and 1 or st.veil end
			arms.inkR.Transparency = inkOn and 0.2 or 1; arms.inkL.Transparency = (inkOn and left) and 0.2 or 1
		end
	end
	return V
end
