--!nolint
-- Figures: the people of the city — Tsubaki, guards, targets, police, passers-by, and the dead — posed every frame from what
-- the simulation says they are doing (js/render.js: person, corpse, gait, blade, carried, phoneIn, torchIn). Rig builds the
-- bodies and stands them up; Weapons builds what is in their hands; Viewmodel is what Tsubaki sees of herself through her
-- own eyes. Figures are pooled: only people near the player have one, and those a long way off are drawn with eight parts.
local Draw = require(script.Parent.Draw)
local Weapons = require(script.Parent.Weapons)
local PeopleMod = require(script.Parent.People)
local S, hex = Draw.S, Draw.hex
local M = Enum.Material
local PI, TAU = math.pi, math.pi * 2
local sin, cos, sqrt, abs, min, max, clamp, exp, floor = math.sin, math.cos, math.sqrt, math.abs, math.min, math.max, math.clamp, math.exp, math.floor

return function(G)
	local Rig = require(script.Parent.Rig)(G)
	local VM = require(script.Parent.Viewmodel)(G, Rig)
	local HS = G.HS
	local folder = Instance.new("Folder"); folder.Name = "People"; folder.Parent = workspace
	local People = PeopleMod(G); People.start()
	local RANGE = 1100 -- (units) how far off people are drawn
	local NEAR, NEAR_OUT = 420, 470 -- inside this they are drawn in full
	local function ease(u) return u * u * (3 - 2 * u) end

	local pool, figs, stamp = {}, {}, 0
	local HEADLESS = { "head", "hair", "hairA", "hairB", "acc1", "acc2", "neck", "armL", "armR", "foreL", "foreR", "handL", "handR" } -- what is not drawn of her when the view is from her own eyes
	local View = {}
	local function dropGun(f)
		if f.gun then f.gun.model:Destroy(); f.gun = nil end
		if f.kits then for _, k in f.kits do k.model:Destroy() end; f.kits = nil end
	end
	local function release(n, f)
		figs[n] = nil
		if f.av then f.av = nil; f.fade = nil end
		f.model.Parent = nil; f.bb.Enabled = false; f.torch.Enabled = false
		if f.hl then f.hl.Enabled = false end
		pool[#pool + 1] = f
	end
	local function get(n, fit)
		local f = figs[n]
		if f and f.uid ~= n.uid then release(n, f); f = nil end -- (the same table, a new passer-by)
		if not f then
			f = table.remove(pool) or Rig.make()
			f.uid = n.uid; f.gx = n.x; f.gy = n.y; f.ph = math.random() * TAU; f.amt = 0; f.run = 0; f.v = 0; f.hyaw = 0; f.fresh = true
			f.said = ""; f.label.Text = ""; f.corpseKey = nil; f.ph0 = math.random() * TAU; f.bloodG = nil
			if f.fpHid then f.fpHid = false; for _, name in HEADLESS do Rig.show(f, f[name], true) end; f.lod = -1 end
			figs[n] = f
			f.model.Parent = folder
		end
		if f.fit ~= fit then
			f.torch.Parent = f.torso; Rig.strip(f); dropGun(f)
			f.torchAt = nil; f.phoneLit = nil; f.cigHot = nil; f.inkCol = nil; f.inkLight = nil; f.bloodG = nil
			Rig.fade(f, 0); Rig.skin(f, fit)
		end
		f.stamp = stamp
		return f
	end

	local function overhead(f, text, col)
		if f.said ~= text then
			f.said = text; f.label.Text = text; f.bb.Enabled = text ~= ""
		end
		if text ~= "" and col then f.label.TextColor3 = col end
	end
	local GOLD, RED, CYAN, YEL, WHITE = Color3.fromRGB(232, 195, 90), Color3.fromRGB(255, 60, 70), Color3.fromRGB(0, 240, 255), Color3.fromRGB(255, 220, 90), Color3.new(1, 1, 1)
	local function highlight(f, on, col)
		if not on then if f.hl then f.hl.Enabled = false end; return end
		if not f.hl then
			local h = Instance.new("Highlight")
			h.DepthMode = Enum.HighlightDepthMode.AlwaysOnTop; h.FillTransparency = 0.55; h.OutlineTransparency = 0
			h.Parent = f.model; f.hl = h
		end
		f.hl.FillColor = col; f.hl.OutlineColor = col; f.hl.Enabled = true
	end

	-- ---------------------------------------------------------------- how a body moves
	-- The walk-cycle: phase, strength and pace, from how far the figure has moved.
	local function gait(f, e, dt)
		local d = G.hypot(e.x - f.gx, e.y - f.gy) / HS
		f.gx = e.x; f.gy = e.y
		if dt > 0 and d < 60 then
			local v, k = d / dt, min(1, dt * 10)
			f.v += (v - f.v) * k
			f.ph += d * (0.25 - 0.09 * f.run); f.amt += (min(1, v / 40) - f.amt) * k; f.run += (clamp((v - 75) / 55, 0, 1) - f.run) * k
		end
	end
	local P = { ltoe = 0, rtoe = 0 } -- the pose being put together (see Rig.pose)
	local KEYS = { "hipF", "hipU", "hipR", "lean", "twist", "nod", "hy", "lfF", "lfU", "lfR", "rfF", "rfU", "rfR", "ltoe", "rtoe", "lhF", "lhU", "lhR", "rhF", "rhU", "rhR" }
	local RATES = { 12, 14, 12, 10, 12, 10, 8, 30, 30, 30, 30, 30, 30, 30, 30, 16, 16, 16, 16, 16, 16 }
	-- One foot of a step: u = how far round the cycle it is (the first half on the ground, going back; the second in the air, coming forward).
	local function step(u, A, lift, run)
		if u < 0.5 then return A * (1 - 4 * u), 0, 0 end
		local s = (u - 0.5) * 2
		return A * (-1 + 2 * ease(s)), sin(PI * s) * lift + run * 2.2 * sin(PI * min(1, s * 1.6)) * (lift > 0 and 1 or 0), sin(PI * s) * (0.45 + 0.5 * run)
	end
	-- Legs, hips and the swing of the arms for somebody standing, walking, running or creeping (low: 0..1).
	local function walk(f, low, t)
		local D, amt, run, ph = f.D, f.amt, f.run, f.ph
		local A = (5.6 + 2.0 * run + (3.0 - 5.6 - 2.0 * run) * low) * amt
		local lift = (1.5 + 3.0 * run + (1.0 - 1.5 - 3.0 * run) * low) * amt
		local u = (ph / TAU) % 1
		local lF, lL, lT = step(u, A, lift, run * amt)
		local rF, rL, rT = step((u + 0.5) % 1, A, lift, run * amt)
		local sx = D.hipx + 0.25
		P.lfF = lF + 2.0 * low; P.lfU = D.ankle + lL; P.lfR = -sx - 0.5 * low; P.ltoe = lT
		P.rfF = rF - 2.4 * low; P.rfU = D.ankle + rL + 0.9 * low; P.rfR = sx + 0.5 * low; P.rtoe = rT + 0.5 * low
		local reach = (D.thigh + D.shin) * 0.985
		local top = D.ankle + sqrt(max(4, reach * reach - (A + 2.4 * low) * (A + 2.4 * low)))
		local breathe = sin(t * 1.9 + f.ph0) * 0.07 * (1 - amt)
		P.hipU = min(top, D.hip - low * D.hip * 0.4 - amt * (0.3 + 0.55 * run) * (0.5 + 0.5 * cos(2 * ph))) + breathe
		P.hipF = 0; P.hipR = sin(ph) * 0.3 * amt
		P.lean = low * 0.5 + amt * (0.03 + 0.2 * run); P.twist = sin(ph) * 0.1 * amt * (1 + run); P.nod = -low * 0.32; P.hy = 0
		-- arms: each swings with the leg across from it, the elbows bending as the pace picks up
		local sw = cos(ph) * amt
		local hang = D.upper + D.fore - 0.55
		local sF, sU = P.hipF + sin(P.lean) * (D.sh - D.hip), P.hipU + cos(P.lean) * (D.sh - D.hip)
		local bend = run * amt * 2.8 + low * 1.4
		P.lhF = sF + 0.5 - sw * (2.7 + 1.9 * run) + bend * 0.5; P.lhU = sU - hang + abs(sw) * 0.8 + bend; P.lhR = -(D.shx + 0.9)
		P.rhF = sF + 0.5 + sw * (2.7 + 1.9 * run) + bend * 0.5; P.rhU = sU - hang + abs(sw) * 0.8 + bend; P.rhR = D.shx + 0.9
		P.lpF = -1; P.lpU = -0.3; P.lpR = -0.7; P.rpF = -1; P.rpU = -0.3; P.rpR = 0.7
		P.crisp = false
	end
	-- where the chest is, from the hips and the lean (hands are placed from it)
	local function chest(f)
		local D = f.D
		return P.hipF + sin(P.lean) * (D.chest - D.hip), P.hipU + cos(P.lean) * (D.chest - D.hip)
	end
	local function handL(f, a, b, c, pF, pU, pR) local cF, cU = chest(f); P.lhF = cF + a; P.lhU = cU + b; P.lhR = c; if pF then P.lpF = pF; P.lpU = pU; P.lpR = pR end end
	local function handR(f, a, b, c, pF, pU, pR) local cF, cU = chest(f); P.rhF = cF + a; P.rhU = cU + b; P.rhR = c; if pF then P.rpF = pF; P.rpU = pU; P.rpR = pR end end
	-- ease the pose towards what was asked for, so that nothing jumps from one stance to the next
	local function settle(f, dt)
		local sm = f.sm
		if f.fresh then
			for _, key in KEYS do sm[key] = P[key] end
			f.fresh = false
			return
		end
		for i, key in KEYS do
			local k = (P.crisp and i > 15) and 1 or (1 - exp(-dt * RATES[i]))
			local v = sm[key] + (P[key] - sm[key]) * (dt > 0 and k or 0)
			sm[key] = v; P[key] = v
		end
	end

	-- ---------------------------------------------------------------- the sword (js/render.js: blade)
	-- The cuts, each as three moments — raised, through the target, finished: where the right hand is (forward, up and right of
	-- the chest, in pixels), which way the blade points, how far the shoulders turn against the hips, how far the back bends.
	local CUTS = {
		{ p = { { 0.6, 6.8, 3.6 }, { 6.2, 2.2, 0.6 }, { 3.8, -3.4, -3.2 } }, d = { { -0.55, 0.8, 0.25 }, { 0.9, 0.35, -0.25 }, { 0.55, -0.45, -0.7 } }, tw = { -0.55, 0.6 }, ln = { 0, 0.22 } }, -- kesa-giri: down across from the right shoulder
		{ p = { { 2.8, 0, -4.2 }, { 6.4, 0.8, 0.4 }, { 3.2, 1.6, 5 } }, d = { { -0.3, 0.1, -0.95 }, { 0.97, 0.05, 0.2 }, { 0.1, 0.25, 0.96 } }, tw = { 0.6, -0.65 }, ln = { 0.1, 0.1 } },           -- back across, level
		{ p = { { -0.4, 8.2, 1 }, { 5.8, 3.4, 0.8 }, { 5.2, -3.2, 0.8 } }, d = { { -0.65, 0.75, 0 }, { 0.85, 0.52, 0 }, { 0.8, -0.6, 0 } }, tw = { 0, 0 }, ln = { -0.12, 0.4 } },                   -- shōmen: straight down from overhead
	}
	local SCAB = { -0.86, -0.42, -0.08 } -- the way the scabbard at her hip points
	-- The same cuts seen through her own eyes, measured from the eye along the line of sight (ahead, up, right).
	local FCUTS = {
		{ p = { { 6, -0.6, 4.8 }, { 6.9, -2, 1.2 }, { 6, -4.6, -2.6 } }, d = { { 0.3, 0.92, 0.25 }, { 0.82, 0.42, -0.38 }, { 0.55, -0.3, -0.78 } }, tw = { 0, 0 }, ln = { 0, 0 } },
		{ p = { { 6, -3, -1.6 }, { 6.9, -2.4, 1.2 }, { 6, -2, 4.8 } }, d = { { 0.4, 0.2, -0.9 }, { 0.95, 0.22, 0.05 }, { 0.42, 0.3, 0.86 } }, tw = { 0, 0 }, ln = { 0, 0 } },
		{ p = { { 5.6, -0.8, 2.8 }, { 6.9, -1.6, 1.8 }, { 6.6, -4.6, 1.6 } }, d = { { 0.05, 1, -0.05 }, { 0.72, 0.69, -0.1 }, { 0.92, -0.38, -0.1 } }, tw = { 0, 0 }, ln = { 0, 0 } },
	}
	local function norm(v) local l = sqrt(v[1] * v[1] + v[2] * v[2] + v[3] * v[3]); if l < 1e-9 then l = 1 end; return { v[1] / l, v[2] / l, v[3] / l } end
	for _, list in { CUTS, FCUTS } do
		for _, C in list do C.u = norm({ C.p[1][1] - C.p[3][1] + (C.d[1][1] - C.d[3][1]) * 8, C.p[1][2] - C.p[3][2] + (C.d[1][2] - C.d[3][2]) * 8, C.p[1][3] - C.p[3][3] + (C.d[1][3] - C.d[3][3]) * 8 }) end -- the back of the blade trails the cut
	end
	-- Where a blade is held when nothing else is happening — hand, the way it points, the way its back faces, both hands on it —
	-- the path out of the scabbard (hip, scab), and the plunge of a drop from above.
	local HOLD = {
		tp = { stand = { { 4.2, -2.5, 0.6 }, { 0.72, 0.68, -0.05 }, { -0.68, 0.72, 0 }, true }, low = { { 3.6, -3.2, 3 }, { 0.9, -0.12, -0.4 }, { 0.1, 1, 0 }, false }, run = { { 0.4, -5.4, 3.9 }, { -0.8, -0.5, 0.33 }, { -0.5, 0.85, 0 }, false },
			hip = { { 3.9, -3.3, -2.9 }, { 6.2, -3, -1.2 } }, scab = { SCAB, { 0.35, 0.05, -1.1 } }, leap = { { 1.4, 7.4, 0.6 }, { 3.6, -1.6, 0.6 }, { 0.32, -0.95, 0 }, { 0.95, 0.32, 0 } } },
		fp = { stand = { { 6, -3.6, 2.2 }, { 0.78, 0.58, -0.24 }, { -0.6, 0.8, 0 }, false }, low = { { 5.6, -3.9, 3 }, { 0.92, 0.1, -0.38 }, { 0, 1, 0 }, false }, run = { { 5, -4.3, 3.3 }, { 0.88, 0.3, -0.36 }, { -0.3, 0.95, 0 }, false },
			hip = { { 3.6, -8, -3.6 }, { 6, -5.5, -1.5 } }, scab = { { 0.1, -0.4, -0.9 }, { 0.5, 0, -0.9 } }, leap = { { 4.6, 1.6, 0.6 }, { 5.2, -5, 0.6 }, { 0.45, -0.9, 0 }, { 0.9, 0.45, 0 } } },
	}
	local function lerp3(a, b, u) return { a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, a[3] + (b[3] - a[3]) * u } end
	local function bez(s, m, e, u) -- from s to e by way of m
		local c = { 2 * m[1] - (s[1] + e[1]) / 2, 2 * m[2] - (s[2] + e[2]) / 2, 2 * m[3] - (s[3] + e[3]) / 2 }
		return lerp3(lerp3(s, c, u), lerp3(c, e, u), u)
	end
	local BL = { id = nil, t = 9, out = 9, h = { 4.2, -2.5, 0.6 }, d = { 0.72, 0.68, -0.05 }, u = { -0.68, 0.72, 0 }, two = true, tw = 0, ln = 0, trail = false, fp = false, hipU = 0, hipB = 0 }
	-- Work out where the blade is this frame: BL.h (the right hand), .d (the way it points), .u (the way its back faces), .two
	-- (both hands), measured from the chest — or from the eye in first person — and how the trunk moves with it.
	local function blade(e, w, wid, sw, climb, low, fast, dt, fp)
		local H = fp and HOLD.fp or HOLD.tp
		local q, hitAt = sw / (w.cd + 0.14), w.hitAt or 0.1
		local t0, t1 = hitAt * 0.45, hitAt * 1.55
		local Pp, Dv, U, two, k, tw, ln = H.stand[1], H.stand[2], H.stand[3], H.stand[4], 13, 0, 0
		BL.trail = false; BL.hipU = 0; BL.hipB = 0
		if e.leap then -- dropping on someone: the point goes down first
			local u = clamp(e.leap.t / e.leap.dur, 0, 1)
			Pp = lerp3(H.leap[1], H.leap[2], ease(clamp((u - 0.5) / 0.5, 0, 1))); Dv = H.leap[3]; U = H.leap[4]; ln = 0.35 * u; k = 40; two = not fp
		elseif q < 1 and not climb then
			-- which cut: of three that run together it is the one the simulation says; a cut made any other way takes them in turn
			local n = (e.swingCutN == e.swingN and e.swingCut) or ((e.swingN or 0) + (wid == "odachi" and 1 or 2)) % 3
			local C = (fp and FCUTS or CUTS)[n + 1]
			local g = ease(clamp((sw - t0) / (t1 - t0), 0, 1))
			if q < 0.68 then -- up, through, and held for a moment where it ends
				Pp = bez(C.p[1], C.p[2], C.p[3], g); Dv = bez(C.d[1], C.d[2], C.d[3], g); U = C.u; k = sw < t0 and 90 or 999; two = not fp
				tw = C.tw[1] + (C.tw[2] - C.tw[1]) * g; ln = C.ln[1] + (C.ln[2] - C.ln[1]) * g
				local b = sin(PI * q / 0.68)
				if not fp then BL.hipU = -0.9 * b; BL.hipB = -1.7 * b end -- the weight drops and goes in behind it
			end
			if sw > t0 and q < 0.72 then BL.trail = true end
		elseif BL.t < 0.3 or BL.out < 1 then -- out of the scabbard, or back into it: the same path one way or the other
			local u = ease(BL.out < 1 and clamp(1 - BL.out / 0.3, 0, 1) or BL.t / 0.3)
			local St = H.stand
			Pp = bez(H.hip[1], H.hip[2], St[1], u); Dv = bez(H.scab[1], H.scab[2], St[2], u); U = lerp3({ 0.2, 1, 0 }, St[3], u); two = St[4] and u > 0.8 and BL.out > 1; k = 999; tw = 0.35 * (1 - u)
		elseif low then Pp, Dv, U, two = H.low[1], H.low[2], H.low[3], H.low[4]      -- creeping: held low and ready
		elseif fast then Pp, Dv, U, two = H.run[1], H.run[2], H.run[3], H.run[4] end -- running: in one hand, out of the way
		if BL.fp ~= fp then BL.fp = fp; k = 999 end                                  -- the view has changed: the same hold, measured from somewhere else
		local f1 = k > 900 and 1 or 1 - exp(-dt * k)
		local f2 = k > 50 and f1 or min(1, dt * 9)
		BL.h = lerp3(BL.h, Pp, f1); BL.d = norm(lerp3(BL.d, Dv, f1)); BL.u = lerp3(BL.u, U, f1); BL.two = two; BL.crisp = k > 50
		BL.tw += ((fp and 0 or tw) - BL.tw) * f2; BL.ln += ((fp and 0 or ln) - BL.ln) * f2
		return w.range * 0.34
	end

	-- ---------------------------------------------------------------- what people carry
	local function build_pack(col) return function(B) B(4.6, 6.2, 2.5, col, M.Fabric); B(3.4, 3.2, 0.7, Color3.new(col.R * 0.6, col.G * 0.6, col.B * 0.6), M.Fabric) end end
	local function carried(f, fit)
		local c, col = fit.carry, fit.bag
		local cF, cU = chest(f)
		if c == "pack" then
			local p = Rig.extra(f, "pack", build_pack(col))
			local sl, cl = sin(P.lean), cos(P.lean)
			Rig.box(p[1], cF - 2.9 * cl - 1.3 * sl, cU - 1.3 * cl + 2.9 * sl, P.hipR, 0, 0, 1, sl, cl, 0)
			Rig.box(p[2], cF - 4.2 * cl - 2.3 * sl, cU - 2.3 * cl + 4.2 * sl, P.hipR, 0, 0, 1, sl, cl, 0)
		elseif c == "case" then -- a briefcase, down at arm's length
			local p = Rig.extra(f, "case", function(B) B(1.3, 4.6, 6.6, Color3.new(0.055, 0.045, 0.04)); B(1.4, 0.36, 1.0, GOLD, M.Metal) end)
			Rig.flat(p[1], P.lhF, P.lhU - 3.4, P.lhR); Rig.flat(p[2], P.lhF, P.lhU - 1.3, P.lhR)
		elseif c == "tote" then -- a bag on a long strap across the body
			local p = Rig.extra(f, "tote", function(B) B(1.8, 4.2, 5.2, col, M.Fabric); B(0.34, 0.34, 9.6, col, M.Fabric) end)
			local bF, bU, bR = P.hipF + 0.2, P.hipU - 0.4, P.hipR + 3.7
			Rig.flat(p[1], bF, bU, bR); Rig.seg(p[2], bF, bU + 2.1, bR, cF, cU + 3.1, P.hipR - 2.1)
		elseif c == "bag" then -- a carrier bag from the convenience store
			local p = Rig.extra(f, "bag", function(B) B(2, 4, 3, Color3.new(0.84, 0.86, 0.88)) end)
			Rig.flat(p[1], P.lhF, P.lhU - 2.7, P.lhR)
		end
	end
	local function phoneIn(f, lit) -- a phone in the right hand, its screen towards its owner
		local p = Rig.extra(f, "phone", function(B) B(1.16, 2.1, 0.2, Color3.new(0.03, 0.03, 0.04)); B(0.96, 1.84, 0.06, Color3.new(0.72, 0.86, 1), M.Neon) end)
		Rig.flat(p[1], P.rhF + 0.5, P.rhU + 1, P.rhR - 0.2)
		Rig.flat(p[2], P.rhF + 0.5 - 0.12, P.rhU + 1, P.rhR - 0.2)
		local glow = lit and Color3.new(0.72, 0.86, 1) or Color3.new(0.08, 0.1, 0.12)
		if f.phoneLit ~= lit then f.phoneLit = lit; p[2].Color = glow; p[2].Material = lit and M.Neon or M.SmoothPlastic end
	end
	-- A guard's torch: the barrel in his left hand, the head and the lit lens. The light it throws is a SpotLight in its head.
	local function torchIn(f)
		local p = Rig.extra(f, "torch", function(B)
			B(0.8, 0.8, 3.2, Color3.new(0.03, 0.03, 0.035), M.Metal); B(1.15, 1.15, 0.7, Color3.new(0.03, 0.03, 0.035), M.Metal); B(0.92, 0.92, 0.92, Color3.new(1, 0.95, 0.82), M.Neon, "ball")
		end)
		local hF, hU, hR = P.lhF + P.ldF * 0.8, P.lhU + P.ldU * 0.8, P.lhR + P.ldR * 0.8
		Rig.seg(p[1], hF - 0.9, hU + 0.25, hR, hF + 2.3, hU - 0.2, hR)
		Rig.seg(p[2], hF + 2.3, hU - 0.2, hR, hF + 2.99, hU - 0.3, hR)
		Rig.flat(p[3], hF + 2.9, hU - 0.3, hR)
		if f.torchAt ~= p[2] then f.torchAt = p[2]; f.torch.Parent = p[2] end
	end
	local function umbrella(f, col)
		local p = Rig.extra(f, "umb", function(B)
			B(0.44, 0.44, 16.9, hex("#2a2c34"), M.Metal); B(0.5, 17.6, 17.6, col, M.Fabric, "cyl"); B(1.0, 11.5, 11.5, col, M.Fabric, "cyl"); B(0.8, 3.6, 3.6, col, M.Fabric, "cyl")
		end)
		local hF, hU, hR = P.rhF + P.rdF * 0.8, P.rhU + P.rdU * 0.8, P.rhR + P.rdR * 0.8
		Rig.seg(p[1], hF, hU - 1.4, hR, hF, hU + 15.5, hR)
		Rig.box(p[2], hF, hU + 12.3, hR, 0, 1, 0, 1, 0, 0); Rig.box(p[3], hF, hU + 13.4, hR, 0, 1, 0, 1, 0, 0); Rig.box(p[4], hF, hU + 14.6, hR, 0, 1, 0, 1, 0, 0)
	end
	local function cigarette(f, left, hot)
		local p = Rig.extra(f, "cig", function(B) B(0.18, 0.18, 0.95, Color3.new(0.9, 0.9, 0.86)); B(0.24, 0.24, 0.24, Color3.new(1, 0.42, 0.08), M.Neon) end)
		local sd = left and -1 or 1
		local hF, hU, hR
		if left then hF, hU, hR = P.lhF + P.ldF * 1.2, P.lhU + P.ldU * 1.2, P.lhR + P.ldR * 1.2 else hF, hU, hR = P.rhF + P.rdF * 1.2, P.rhU + P.rdU * 1.2, P.rhR + P.rdR * 1.2 end
		Rig.seg(p[1], hF + 0.3, hU + 0.4, hR - 0.2 * sd, hF + 1.2, hU + 0.5, hR - 0.3 * sd)
		Rig.flat(p[2], hF + 1.2, hU + 0.5, hR - 0.3 * sd)
		if f.cigHot ~= hot then f.cigHot = hot; p[2].Color = hot and Color3.new(1, 0.7, 0.3) or Color3.new(0.8, 0.3, 0.06) end
	end

	-- ---------------------------------------------------------------- the dead
	-- A body goes down backwards over a second or so and stays where it ends: on its back, arms thrown out, one knee up.
	local function lie(f, x, h, y, ang, t, lod)
		local D, k = f.D, f.k
		local key = x .. "," .. y .. "," .. lod
		if t >= 3 and f.corpseKey == key then return end -- once it has settled there is nothing to work out again unless it is dragged
		f.corpseKey = t >= 3 and key or nil
		local g = ease(clamp(t / 1.1, 0, 1))
		local buckle = ease(clamp(t / 0.45, 0, 1))
		local tilt = g * PI / 2
		-- the feet stay near where they stood while the knees give; then the whole of it goes over, and ends centred where the simulation has the body
		Rig.frame(x + cos(ang) * 13 * g * k, h, y + sin(ang) * 13 * g * k, ang, k, tilt, 1.75 * g)
		local sx = D.hipx + 0.4
		P.hipF = -1.2 * buckle * (1 - g); P.hipU = D.hip - 3.2 * buckle * (1 - g); P.hipR = 0
		P.lean = -0.1 * buckle; P.twist = 0.08 * g; P.nod = -0.25 * g; P.hy = 0.6 * g
		P.lfF = 0.4 * g; P.lfU = D.ankle; P.lfR = -sx - 1.2 * g; P.ltoe = 0.5 * g
		P.rfF = 3.6 * g; P.rfU = D.ankle + 5.2 * g; P.rfR = sx + 0.6 * g; P.rtoe = 0.9 * g
		local sU = P.hipU + D.sh - D.hip
		local hang = D.upper + D.fore - 0.55
		P.lhF = 0.4 - 1.2 * g; P.lhU = sU - hang + g * (hang - 2.4); P.lhR = -(D.shx + 0.9) - 5.6 * g
		P.rhF = 0.4 - 1.2 * g; P.rhU = sU - hang + g * (hang + 2.2); P.rhR = D.shx + 0.9 + 4.8 * g
		P.lpF = -1; P.lpU = -0.6; P.lpR = -0.4; P.rpF = -1; P.rpU = -0.2; P.rpR = 0.6
		f.fresh = true
		Rig.pose(f, P)
	end
	local BLOOD = Color3.new(0.36, 0.03, 0.07)
	local function corpse(b, kind, lod)
		local fit = Rig.fit(b, kind)
		local f = get(b, fit)
		Rig.setLod(f, lod)
		local t = G.time - (b.deadAt or -99)
		lie(f, b.x, 0, b.y, b.bodyAng or b.ang or 0, t, lod)
		overhead(f, b.ko and "z" or "", WHITE)
		f.torch.Enabled = false
		highlight(f, false)
		if lod == 0 then
			if not b.ko and not b.hidden then -- (someone choked out lies the same way, but in no blood)
				local g = clamp(t / 1.4, 0, 1)
				local p = Rig.extra(f, "blood", function(B) local d = B(0.05 / f.u, 1, 1, BLOOD, M.SmoothPlastic, "cyl"); d.Size = Vector3.new(0.05, 0.2, 0.2) end)
				if f.bloodG ~= g or f.bloodX ~= b.x or f.bloodY ~= b.y then
					f.bloodG = g; f.bloodX = b.x; f.bloodY = b.y
					local r = max(0.1, 13 * g * 2 * S)
					p[1].Size = Vector3.new(0.05, r, r); p[1].CFrame = CFrame.new(b.x * S, 0.5 * S, b.y * S) * CFrame.Angles(0, 0, PI / 2)
				end
			end
			if b.flower and t > 1.3 then -- the camellia left on a contract
				local p = Rig.extra(f, "flower", function(B) B(4.4 / HS, 4.4 / HS, 4.4 / HS, Color3.fromRGB(224, 42, 60), M.Neon, "ball") end)
				p[1].CFrame = CFrame.new(b.x * S, 5 * S, b.y * S)
			end
			Rig.tidy(f)
		end
	end

	-- ---------------------------------------------------------------- one living person
	local function headTurn(f, e, a, dt, fit, kind, busy)
		local pl = G.player
		local dx, dy = pl.x - e.x, pl.y - e.y
		local d = G.hypot(dx, dy)
		local da = G.angDiff(math.atan2(dy, dx), a)
		local want = (d < 130 * HS and not pl.car and not busy and (kind ~= "civ" or fit.nosy) and abs(da) < 1.6) and clamp(da, -1.1, 1.1) or 0
		f.hyaw += (want - f.hyaw) * min(1, dt * 5)
		return f.hyaw
	end
	local function npcGun(f)
		if not f.gun then f.gun = Weapons.gun("pistol", false, false, false, f.u) end
		return f.gun
	end
	local function drawNpc(n, dt, focus, lod)
		local kind = n.kind
		local fit = Rig.fit(n, kind)
		local f = get(n, fit)
		Rig.setLod(f, lod)
		gait(f, n, dt)
		f.corpseKey = nil
		local t, a, v, D = G.time, n.ang, f.v, f.D
		local armedKind = kind == "guard" or kind == "cop"
		local alert = armedKind and n.state == "alert"
		local ready = armedKind and (n.state == "investigate" or n.state == "search")
		local phone = kind == "civ" and (n.panicT or 0) > 0
		local stun = (n.stunT or 0) > 0
		local calm = not phone and not stun and n.state ~= "flee" and n.state ~= "alert"
		local texting = calm and kind == "civ" and fit.habit == "phone" and v < 40
		local smoking = calm and fit.habit == "smoke" and v < 6 and not ready and not n.torch
		Rig.frame(n.x, 0, n.y, a, f.k)
		walk(f, stun and 1 or 0, t)
		local gunDir, gunDown = nil, -0.9
		if armedKind and not stun then
			local kickP = max(0, 1 - (t - (n.shotAt or -9)) / 0.14)
			if alert then -- both hands on it, up at the eye
				handR(f, 9.0, 3.0 + kickP * 0.5, 0.9, 0, -1, 0.6); handL(f, 8.3, 2.6 + kickP * 0.4, 0.2, 0, -1, -0.7); gunDown = kickP * 0.25
			elseif ready then handR(f, 5.2, -2.6, 1.0, -0.3, -1, 0.8); handL(f, 4.7, -2.9, 0.3, -0.2, -1, -0.8); gunDown = -0.35 end
			gunDir = true
		end
		if fit.umb and not phone and not stun and n.state ~= "flee" then handR(f, 2.6, 0.4, 2.3, 0, -1, 0.5) end -- holding an umbrella up against the rain
		if texting then handR(f, 3.5, -0.3, 1.2, -0.2, -1, 0.9); P.nod += 0.5 end                                -- head down over a phone
		local drag, smokeLeft = false, gunDir == nil
		if smoking then -- a cigarette, in whichever hand is free: now and then it comes up
			local u = (t * 0.13 + (n.seed or 0) * 7) % 1
			drag = u < 0.2
			if drag then if smokeLeft then handL(f, 2.5, 5.5, -0.9, 0.3, -1, -0.9) else handR(f, 2.5, 5.5, 0.9, 0.3, -1, 0.9) end end
			f.cigU = u
		end
		local torch = n.torch == true and not stun
		if torch and lod == 0 then handL(f, 4.6, -1.7, -2.1, -0.2, -1, -0.9) end                                -- a torch in the left hand, held out ahead of him
		if phone then handR(f, 0.9, 5.9, 2, 0.6, -1, 0.8) end                                                    -- calling the police
		if stun then handL(f, 1.4, 6, -2.3, 0.4, -0.6, -1); handR(f, 1.4, 6, 2.3, 0.4, -0.6, 1); P.nod += 0.55; P.lean += 0.35 end -- reeling, head in hands
		if (n.flinchT or 0) > 0 and not stun then -- hit, and still standing: the trunk is jolted the way the blow was going, and comes back
			local heavy = (n.flinchK or 0.6) >= 1
			local dur = heavy and 0.42 or 0.28
			local u = clamp(n.flinchT / dur, 0, 1)
			local k = (n.flinchK or 0.6) * min(1, (dur - n.flinchT) / 0.03 + 0.35) * u * u
			local rel = (n.flinchDir or a) - a
			P.lean += cos(rel) * 0.55 * k; P.twist += sin(rel) * 0.7 * k; P.nod += cos(rel) * 0.3 * k
		end
		if kind == "civ" and fit.talks and v < 6 and calm and not texting and not fit.umb then -- talking: a hand that will not keep still
			handR(f, 3.2 + sin(t * 2.1 + n.seed) * 0.9, -1.6 + sin(t * 3.3 + n.seed * 2) * 1.0, 2.3, -0.3, -1, 0.8); P.nod += sin(t * 1.7 + n.seed) * 0.06
		end
		if not stun and lod == 0 then P.hy = headTurn(f, n, a, dt, fit, kind, texting) end
		settle(f, dt)
		Rig.pose(f, P)
		-- what is in their hands
		if lod == 0 then
			if gunDir then
				local kit = npcGun(f)
				local hF, hU, hR = P.rhF + P.rdF * 0.85, P.rhU + P.rdU * 0.85, P.rhR + P.rdR * 0.85
				Weapons.place(kit, f.model, Rig.grip(hF, hU, hR, sqrt(1 - gunDown * gunDown), gunDown, 0, 0, 1, 0), 1)
			elseif f.gun then Weapons.hide(f.gun) end
			if fit.umb and not phone and not stun and n.state ~= "flee" then umbrella(f, fit.umb) end
			if texting then phoneIn(f, true) elseif phone then phoneIn(f, false) end
			if smoking then cigarette(f, smokeLeft, drag and f.cigU > 0.06 and f.cigU < 0.16) end
			if torch then torchIn(f) elseif f.torchAt then f.torchAt = nil; f.torch.Parent = f.torso end
			if fit.carry and not stun then carried(f, fit) end
			Rig.tidy(f)
		else
			if f.gun then Weapons.hide(f.gun) end
			if f.torchAt then f.torchAt = nil; f.torch.Parent = f.torso end
		end
		f.torch.Enabled = torch
		if (n.barkT or 0) > 0 and n.bark ~= "" then overhead(f, n.bark, WHITE)
		elseif kind == "civ" then overhead(f, ((n.panicT or 0) > 0 and type(n.call) == "table") and "☎" or "", YEL)
		elseif alert then overhead(f, "!", RED)
		elseif (n.sus or 0) > 0.05 then overhead(f, "?", YEL:Lerp(RED, clamp(n.sus, 0, 1)))
		else overhead(f, "", WHITE) end
		local mark = kind == "target" or n.mark
		if n.tagged then highlight(f, true, mark and GOLD or CYAN)
		elseif focus and kind ~= "civ" then highlight(f, true, mark and GOLD or RED)
		else highlight(f, false) end
	end

	-- ---------------------------------------------------------------- Tsubaki
	local face, aimT = PI / 2, 0 -- which way her body is turned, and how long she keeps her weapon raised
	local fallen = { x = 0, y = 0, seed = 0 }
	local trail = { parts = {}, pts = {}, n = 0 }
	local function trailHide() if trail.on then trail.on = false; trail.n = 0; for _, p in trail.parts do p.Transparency = 1 end end end
	-- The path the point of the blade has just swept hangs in the air for a moment.
	local function trailDraw(tip)
		local T = trail
		if #T.parts == 0 then for i = 1, 6 do T.parts[i] = Draw.beam(folder, 0, 0, 0, 0, 0, 1, 0.05, Color3.new(1, 0.4, 0.1)); T.parts[i].Transparency = 1 end end
		T.on = true
		T.n = min(7, T.n + 1)
		for i = T.n, 2, -1 do T.pts[i] = T.pts[i - 1] end
		T.pts[1] = tip
		for i = 1, 6 do
			local a, b = T.pts[i], T.pts[i + 1]
			local p = T.parts[i]
			if a and b and i < T.n then
				local len = (a - b).Magnitude
				if len > 0.02 then p.Size = Vector3.new(0.05, 0.3 * (1 - i / 8), len); p.CFrame = CFrame.lookAt((a + b) / 2, a); p.Transparency = 0.25 + i * 0.11 else p.Transparency = 1 end
			else p.Transparency = 1 end
		end
	end
	local function playerKit(f, id, sil)
		f.kits = f.kits or {}
		local key = id .. (sil and "+" or "")
		local kit = f.kits[key]
		if kit and not G.WEAPONS[id].melee and Weapons.stale(kit, id) then Weapons.scrap(kit); kit = nil end
		if not kit then
			if G.WEAPONS[id].melee then kit = Weapons.sword(G.WEAPONS[id].range * 0.34 * (f.bu and 0.7 or 1), f.bu or f.u) else kit = Weapons.gun(id, sil, true, false, f.u) end
			f.kits[key] = kit
		end
		for k, other in f.kits do if other ~= kit and k:sub(1, 1) ~= "_" then Weapons.hide(other) end end
		return kit
	end
	local function inkGlow(f, p)
		local mg = G.magic
		local has = p.ink ~= nil and next(p.ink) ~= nil
		local g = has and clamp(1 - (G.time - (mg.castAt or -9)) / 1.1, 0, 1) or 0
		local glow = 2.4 * g * g
		local col = nil
		if glow >= 0.05 and mg.castCol then col = Draw.arr(mg.castCol)
		elseif has and G.aiming then col = Color3.new(0, 0.88, 1); glow = 0.52 end
		return col, glow
	end
	View.inkGlow = inkGlow
	local avHold = {} -- the weapons held by the player's avatar (see Avatar)
	local function drawPlayer(p, dt, firstPerson)
		if avHold.kits and (p.car or firstPerson or not (G.avatar and G.avatar.active)) then for _, k in avHold.kits do Weapons.hide(k) end end
		if p.car then
			local f = figs[p]
			if f then release(p, f) end
			trailHide(); VM.hide()
			G.muzzle = nil
			return
		end
		if G.avatar and G.avatar.active and not firstPerson then -- her own Roblox avatar stands in for her (see Avatar)
			local f = figs[p]
			if f then release(p, f) end
			trailHide(); VM.hide()
			G.muzzle = { p.x + cos(p.ang) * 5, p.z + 16, p.y + sin(p.ang) * 5 }
			-- what she has drawn, in the avatar's hand
			local wid = nil
			if not (p.drag or p.climb or p.swim or not p.armed or p.dead) then wid = p.cur end
			if G.avatar.swinging and not (p.dead or p.swim) and G.WEAPONS[p.swingId or "katana"] then wid = p.swingId or "katana" end -- a cut is made with the blade, whatever else is out
			avHold.u = HS * S * 1.95 -- (drawn large: the avatar's hands are big, and it is seen from further back)
			avHold.bu = HS * S * 2.5 -- (and blades larger still, or they are a hair's width from behind)
			if wid then
				local melee = G.WEAPONS[wid].melee == true
				local kit = playerKit(avHold, wid, not melee and p.sil[wid] == true)
				local cf = G.avatar.grip(melee and (G.avatar.bladeTilt or 0.55) or (G.avatar.recoil or 0), melee)
				if melee and kit.steel and #kit.steel > 1 then -- the cut leaves a streak of light behind the blade
					if not kit.trail then
						local a0, a1 = Instance.new("Attachment"), Instance.new("Attachment")
						a0.Parent = kit.steel[math.max(1, #kit.steel - math.max(1, #kit.steel // 3))]; a1.Parent = kit.steel[#kit.steel]
						local tr = Instance.new("Trail")
						tr.Attachment0 = a0; tr.Attachment1 = a1; tr.Lifetime = 0.07; tr.MinLength = 0; tr.LightEmission = 0.5; tr.FaceCamera = false
						tr.Color = ColorSequence.new(Color3.new(1, 0.9, 0.75), Color3.new(1, 0.35, 0.08))
						tr.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.62), NumberSequenceKeypoint.new(0.4, 0.88), NumberSequenceKeypoint.new(1, 1) }); tr.Enabled = false; tr.Parent = kit.steel[1]
						kit.trail = tr
					end
					kit.trail.Enabled = G.avatar.striking == true
				end
				Weapons.place(kit, G.avatar.folder, cf, 1)
				Weapons.fade(kit, G.magic.veil > 0 and 0.75 or 0)
				if not melee then local m = Weapons.point(kit, cf, kit.muzzle[1], kit.muzzle[2], 0); G.muzzle = { m.X / S, m.Y / S, m.Z / S } end
			elseif avHold.kits then for _, k in avHold.kits do Weapons.hide(k) end end
			return
		end
		local fit = Rig.fit(p, "player")
		local f = get(p, fit)
		Rig.setLod(f, 0)
		local veil = G.magic.veil > 0 and 0.75 or 0
		Rig.fade(f, veil)
		if p.dead then
			if not fallen.deadAt then fallen.deadAt = G.time; fallen.bodyAng = face + PI end
			if f.fpHid then f.fpHid = false; for _, name in HEADLESS do Rig.show(f, f[name], true) end; f.lod = -1; Rig.setLod(f, 0) end
			lie(f, p.x, p.z, p.y, fallen.bodyAng, G.time - fallen.deadAt, 0)
			if f.kits then for _, k in f.kits do Weapons.hide(k) end end
			Rig.tidy(f); trailHide(); VM.hide()
			G.muzzle = nil
			return
		end
		fallen.deadAt = nil; f.corpseKey = nil
		gait(f, p, dt)
		local t, D = G.time, f.D
		if p.cd > 0 or p.swingT > 0 then aimT = 0.8 else aimT = max(0, aimT - dt) end
		if p.climb then face = math.atan2(p.climb.dy, p.climb.dx)
		elseif firstPerson or aimT > 0 or G.aiming then face = p.ang -- in first person the body always faces where you look
		elseif p.moving then face = G.turnTo(face, p.moveAng, 12 * dt) end
		local a = face
		local wid = nil
		if not (p.drag or p.climb or p.swim or not p.armed) then wid = p.cur end -- nothing in the hands until a weapon is drawn
		-- the blade is in her hands while it is the weapon out — and for as long as a cut lasts, whatever else she carries
		local sw = t - (p.swingAt or -9)
		local sid = p.swingId or "katana"
		local held = (wid and G.WEAPONS[wid].melee) and wid or nil
		local want = nil
		if not (p.swim or p.drag) then want = (p.leap or (sw < G.WEAPONS[sid].cd + 0.14 and not p.climb)) and sid or held end
		if want then
			if not BL.id then BL.t = (sw < 0.7 or p.leap) and 9 or 0 end
			BL.id = want; BL.out = 9
		elseif BL.id then
			if BL.out > 1 then BL.out = 0 else BL.out += dt; if BL.out > 0.3 then BL.id = nil; BL.out = 9 end end
		end
		BL.t += dt
		if BL.id then wid = BL.id end
		local w = wid and G.WEAPONS[wid] or nil
		local melee = w ~= nil and w.melee == true
		local aim = 0
		if w and not melee and (aimT > 0 or G.aiming) then aim = wid == "pistol" and 1 or 2 end
		local climb, swim = p.climb ~= nil, p.swim == true
		local air = p.air == true and not climb
		local low = p.sneak == true and not climb and not air
		local v = f.v
		local h = p.z
		Rig.frame(p.x, h, p.y, a, f.k)
		walk(f, low and (1 - 0.45 * (p.peek or 0)) or 0, t)
		local sx = D.hipx + 0.25
		if climb then -- on a wall: reach and step in turn
			local g = (p.z * 0.3) / HS
			P.hipU = D.hip - 2.4; P.hipF = 1.6; P.lean = 0.05; P.twist = 0; P.hipR = 0
			handL(f, 1.6, 6 - 2.8 * sin(g), -2.9, -0.4, -1, -0.7); handR(f, 1.6, 6 + 2.8 * sin(g), 2.9, -0.4, -1, 0.7)
			P.lfF = 0.4 + 1.6; P.lfU = 2.8 + 2.6 * sin(g); P.lfR = -2.1; P.rfF = 0.4 + 1.6; P.rfU = 2.8 - 2.6 * sin(g); P.rfR = 2.1; P.ltoe = 0.4; P.rtoe = 0.4
		elseif swim then -- in water: only the head is above the surface
			local go = min(1, v / 14)
			local ln = 0.15 + 1.1 * go
			P.lean = ln; P.nod = -0.75 * go; P.twist = sin(t * 4) * 0.25 * go; P.hipF = 0; P.hipR = 0
			P.hipU = 3.5 - cos(ln) * (D.neck - D.hip) - (h - 0) / f.k
			local back, kick = sin(ln), sin(t * 9) * 1.3
			local legL = (D.thigh + D.shin) * 0.94
			P.lfF = -back * legL + (1 - go) * sin(t * 2.4) * 1.5; P.lfU = P.hipU - cos(ln) * legL + kick * go; P.lfR = -sx - 0.4
			P.rfF = -back * legL - (1 - go) * sin(t * 2.4) * 1.5; P.rfU = P.hipU - cos(ln) * legL - kick * go; P.rfR = sx + 0.4
			P.ltoe = 1.0; P.rtoe = 1.0
			local sF, sU = P.hipF + sin(ln) * (D.sh - D.hip), P.hipU + cos(ln) * (D.sh - D.hip)
			local ph = t * 4
			P.lhF = sF + go * cos(ph) * 6.2 + (1 - go) * (2.2 + sin(t * 2.2)); P.lhU = sU + go * (sin(ph) * 2.4 - 0.6) - (1 - go) * 1.6; P.lhR = -(D.shx + 1.4 + (1 - go) * (3.4 + cos(t * 2.2)))
			P.rhF = sF - go * cos(ph) * 6.2 + (1 - go) * (2.2 - sin(t * 2.2)); P.rhU = sU - go * (sin(ph) * 2.4 + 0.6) - (1 - go) * 1.6; P.rhR = D.shx + 1.4 + (1 - go) * (3.4 - cos(t * 2.2))
			P.lpF = 0; P.lpU = -1; P.lpR = -1; P.rpF = 0; P.rpU = -1; P.rpR = 1
		elseif air then -- off the ground: knees up, arms out
			P.hipU = D.hip; P.lean = 0.14; P.hipF = 0
			P.lfF = 2.0; P.lfU = D.ankle + 3.4; P.lfR = -sx; P.rfF = -1.8; P.rfU = D.ankle + 1.7; P.rfR = sx; P.ltoe = 0.5; P.rtoe = 0.8
			handL(f, 1.6, -1.2, -(D.shx + 3.2), -0.6, -0.6, -0.6); handR(f, 1.0, -2.0, D.shx + 3.0, -0.6, -0.6, 0.6)
		end
		local rc = G.cam and G.cam.rec
		local kickB, kickP = (rc and w and not melee) and rc.posZ or 0, (rc and w and not melee) and rc.pitchKick * 0.5 or 0
		local near = wid == "smg" and 2.2 or 0
		local gF, gU, gR, uF, uU, uR = nil, 0, 0, 0, 1, 0 -- the way the weapon points, and its top
		local bladeLen = 0
		local fpv = firstPerson and wid ~= nil
		if fpv then
			if melee then bladeLen = blade(p, w, wid, sw, climb, low, v > 42 or air, dt, true) end
		elseif w and not melee then
			local reloading = p.reloadT > 0
			local ru = reloading and clamp(1 - p.reloadT / w.reload, 0, 1) or 0
			if wid ~= "pistol" then
				if aim > 0 then handL(f, 8.6 - near - kickB, 2.9, 0.7, 0, -1, -0.6); handR(f, 3.4 - kickB, 2.5, 1.9, -0.4, -1, 0.9); gF, gU, gR = 1, kickP, -0.06
				else handL(f, 6.6 - near, -3.1, -0.3, 0, -1, -0.6); handR(f, 2.3, -3.8, 2.3, -0.4, -1, 0.9); gF, gU, gR = 4.3 - near, 1.2, -2.6 end
				if reloading then local cF, cU = chest(f); P.lhF = P.rhF + 1.8; P.lhU = P.rhU - 1.9 - sin(PI * ru) * 1.6; P.lhR = P.rhR - 0.3 end
			else
				local down = aim > 0 and 0 or -0.35
				if reloading then -- the muzzle comes up, and the other hand goes for the magazine and back
					local m = sin(PI * ru)
					handR(f, 5.0, -1.0, 1.4, -0.3, -1, 0.8); handL(f, 4.6 - 3.0 * m, -2.2 - 4.2 * m, 0.6 - 3.2 * m, -0.2, -1, -0.8)
					gF, gU, gR = 0.86, 0.45, -0.2
				elseif aim > 0 then
					local shoot = p.cd > w.cd * 0.35 and (1 - p.cd / w.cd) or 0
					handR(f, 9.0 - kickB, 3.0 + kickP * 2, 0.9, 0, -1, 0.6); handL(f, 8.3 - kickB, 2.6 + kickP * 2, 0.2, 0, -1, -0.7)
					gF, gU, gR = 1, kickP, 0
				else
					down = -0.9
					gF, gU, gR = sqrt(1 - down * down), down, 0
				end
			end
		elseif melee then
			bladeLen = blade(p, w, wid, sw, climb, low, v > 42 or air, dt, false)
			P.twist += BL.tw; P.lean += BL.ln; P.hipU += BL.hipU; P.hipF -= BL.hipB
			handR(f, BL.h[1], BL.h[2], BL.h[3], -0.3, -1, 0.8)
			if BL.two then handL(f, BL.h[1] - BL.d[1] * 2.4, BL.h[2] - BL.d[2] * 2.4, BL.h[3] - BL.d[3] * 2.4, -0.3, -1, -0.8) end
			gF, gU, gR = BL.d[1], BL.d[2], BL.d[3]; uF, uU, uR = BL.u[1], BL.u[2], BL.u[3]
			P.crisp = BL.crisp
		end
		if p.drag then handL(f, -3.6, -12, -1.6); handR(f, -3.6, -12, 1.6); P.lean += 0.22 end
		if aim == 0 and not climb then P.hy = clamp(G.angDiff(G.cam.yaw, a), -1.1, 1.1) end -- she looks where you look
		settle(f, dt)
		if firstPerson ~= f.fpHid then -- seen through her own eyes she has no head, and her arms are the ones held up in front of the eye
			f.fpHid = firstPerson
			if firstPerson then for _, name in HEADLESS do Rig.show(f, f[name], false) end
			else for _, name in HEADLESS do Rig.show(f, f[name], true) end; f.lod = -1; Rig.setLod(f, 0) end
		end
		Rig.pose(f, P)
		G.muzzle = nil
		-- what is in her hands
		local sil = wid ~= nil and not melee and p.sil[wid] == true
		if fpv then
			if f.kits then for k, other in f.kits do if k:sub(1, 1) ~= "_" then Weapons.hide(other) end end end
			trailHide()
			VM.update(dt, p, { wid = wid, w = w, aim = aim > 0, melee = melee, BL = BL, len = bladeLen, amt = f.amt, ph = f.ph, fit = fit, sil = sil, veil = veil, ink = inkGlow })
		else
			VM.hide()
			if wid and gF then
				local kit = playerKit(f, wid, sil)
				Weapons.fade(kit, veil)
				local hF, hU, hR = P.rhF + P.rdF * 0.85, P.rhU + P.rdU * 0.85, P.rhR + P.rdR * 0.85
				local cf = Rig.grip(hF, hU, hR, gF, gU, gR, uF, uU, uR)
				if melee then
					Weapons.place(kit, f.model, cf, 1)
					Weapons.blood(kit, clamp(1 - (t - (p.bloodAt or -99)) / 9, 0, 1))
					if BL.trail then trailDraw(Weapons.point(kit, cf, 1.75 + bladeLen, 0.5, 0)) else trailHide() end
				else
					local sa = p.shotId == wid and t - p.shotAt or 9
					Weapons.place(kit, f.model, cf, 1, Weapons.action(wid, sa, p.reloadT > 0 and clamp(1 - p.reloadT / w.reload, 0, 1) or nil, p.mag[wid] <= 0))
					Weapons.readout(kit, clamp(p.mag[wid] / w.mag, 0, 1), G.aiming == true)
					local mz = Weapons.point(kit, cf, kit.muzzle[1], kit.muzzle[2], 0)
					G.muzzle = { mz.X / S, mz.Y / S, mz.Z / S }
					trailHide()
				end
			else
				if f.kits then for k, other in f.kits do if k:sub(1, 1) ~= "_" then Weapons.hide(other) end end end
				trailHide()
			end
		end
		if not swim then -- the scabbard stays at her hip; the hilt shows above it while the sword is in it
			f.kits = f.kits or {}
			local long = BL.id == "odachi" or (not BL.id and p.cur == "odachi")
			local key = long and "_scabL" or "_scab"
			local sc = f.kits[key]
			if not sc then sc = Weapons.scabbard(G.WEAPONS[long and "odachi" or "katana"].range * 0.34, f.u); f.kits[key] = sc end
			local other = f.kits[long and "_scab" or "_scabL"]
			if other then Weapons.hide(other) end
			Weapons.fade(sc, veil); Weapons.setHilt(sc, BL.id == nil)
			Weapons.place(sc, f.model, Rig.grip(P.hipF + 2.2, P.hipU + 1.2, P.hipR - 3.1, SCAB[1], SCAB[2], SCAB[3], 0, 1, 0), 1)
		else
			if f.kits then for k, other in f.kits do if k:sub(1, 1) == "_" then Weapons.hide(other) end end end
		end
		-- her tattoos: alight for a moment after a spell, in the spell's colour, and faintly while she aims
		local col, glow = inkGlow(f, p)
		if col and not firstPerson then
			local ink = Rig.extra(f, "ink", function(B)
				B(f.arW * 0.9, f.arW * 0.9, D.fore * 0.7, CYAN, M.Neon); B(f.arW * 0.9, f.arW * 0.9, D.fore * 0.7, CYAN, M.Neon); local n = B(1.3, 1.3, 0.9, CYAN, M.Neon)
				f.inkLight = Draw.light(n, CYAN, 14, 0)
			end)
			if f.inkCol ~= col then f.inkCol = col; for _, q in ink do q.Color = col end; f.inkLight.Color = col end
			f.inkLight.Brightness = glow
			local e = 0.5
			Rig.seg(ink[1], P.lhF - P.ldF * D.fore * 0.85, P.lhU - P.ldU * D.fore * 0.85, P.lhR - P.ldR * D.fore * 0.85, P.lhF - P.ldF * 0.3, P.lhU - P.ldU * 0.3, P.lhR - P.ldR * 0.3)
			Rig.seg(ink[2], P.rhF - P.rdF * D.fore * 0.85, P.rhU - P.rdU * D.fore * 0.85, P.rhR - P.rdR * D.fore * 0.85, P.rhF - P.rdF * 0.3, P.rhU - P.rdU * 0.3, P.rhR - P.rdR * 0.3)
			Rig.flat(ink[3], P.hdF - P.fcF * 0.9, P.hdU - 2.3, P.hdR)
		elseif f.inkLight then f.inkLight.Brightness = 0 end
		Rig.tidy(f)
	end

	local function lodOf(f, x, y, ex, ey)
		local d = (x - ex) * (x - ex) + (y - ey) * (y - ey)
		return d < ((f and f.lod == 0) and NEAR_OUT * NEAR_OUT or NEAR * NEAR) and 0 or 1
	end
	-- Near to, a person is a blocky Roblox character (People) and the block body worked out above is hidden under it.
	local function overlay(e, kind, lod, dead, dt)
		local f = figs[e]
		if not f then return end
		if lod == 0 and People.ready() then
			f.av = true; f.fade = nil; Rig.fade(f, 1)
			local armed = (kind == "guard" or kind == "cop") and not dead
			local raise = armed and (e.state == "alert" and 1.45 or (e.state == "investigate" or e.state == "search") and 0.75) or 0
			local grip = People.draw(e, Rig.fit(e, kind), dead, dt, raise)
			if f.gun and f.gun.shown then
				if raise > 0 then Weapons.place(f.gun, f.model, grip, 1) else Weapons.hide(f.gun) end
			end
		elseif f.av then f.av = nil; f.fade = nil; Rig.fade(f, 0) end
	end
	function View.update(dt, firstPerson)
		stamp += 1
		People.begin()
		local p = G.player
		local focus = G.focusT > 0
		local eye = G.cam and G.cam.eye
		local ex, ey = eye and eye[1] or p.x, eye and eye[3] or p.y
		for _, n in G.npcs do
			if math.abs(n.x - p.x) < RANGE and math.abs(n.y - p.y) < RANGE and not n.gone then
				local lod = lodOf(figs[n], n.x, n.y, ex, ey)
				if n.dead then corpse(n, n.kind, lod) else drawNpc(n, dt, focus, lod) end
				overlay(n, n.kind, lod, n.dead == true, dt)
			end
		end
		for _, b in G.bodies do
			if not b.gone and math.abs(b.x - p.x) < RANGE and math.abs(b.y - p.y) < RANGE then
				local f = figs[b]
				if not f or f.stamp ~= stamp then
					local lod = lodOf(f, b.x, b.y, ex, ey)
					corpse(b, b.kind or "guard", lod); overlay(b, b.kind or "guard", lod, true, dt)
				end
			end
		end
		People.finish()
		drawPlayer(p, dt, firstPerson == true and not p.dead)
		for n, f in figs do
			if f.stamp ~= stamp then release(n, f) end
		end
	end
	function View.clear()
		People.clear()
		for n, f in figs do release(n, f) end
	end
	return View
end
