--!nolint
-- Camera: a scripted camera over Tsubaki's shoulder (or through her eyes: U), turned with the mouse. It also tells the
-- simulation where the crosshair points — G.cam.shot is the line every shot of hers follows — and answers G.aimPoint,
-- G.kick, G.swingRoll and G.camSnap. What a shot does to the gun in her hands (G.cam.rec, a spring) is worked out here too,
-- and the view from the driving seat and the bonnet of a car.
local Draw = require(script.Parent.Draw)
local S = Draw.S

return function(G)
	local cam = workspace.CurrentCamera
	local HS = G.HS
	local cos, sin, tan, clamp, exp, sqrt, abs = math.cos, math.sin, math.tan, math.clamp, math.exp, math.sqrt, math.abs
	local C = { yaw = math.pi / 2, pitch = -0.12, first = false, dist = 46, kick = 0, idle = 0, fov = 70, sens = 0.0042, roll = 0, rollV = 0, zoom = 0, car = nil }
	G.cam = { yaw = C.yaw, zoom = 0, fp = false, seat = false, roll = 0 }

	-- How each gun kicks (js/player.js): back along the barrel, the muzzle up, a roll in the hand, a little aside; how stiff the
	-- spring that brings it back is and how soon it settles; punch: how far the view itself jolts open.
	local REC = {
		pistol = { back = 0.55, flip = 0.15, roll = 0.07, yaw = 0.03, stiff = 30, damp = 0.5 },
		smg = { back = 0.24, flip = 0.045, roll = 0.09, yaw = 0.035, stiff = 40, damp = 0.55 },
		shotgun = { back = 1.5, flip = 0.15, roll = 0.09, yaw = 0.02, stiff = 14, damp = 0.75, punch = 0.05 },
		rifle = { back = 1.15, flip = 0.09, roll = 0.03, yaw = 0.01, stiff = 17, damp = 0.85, punch = 0.04 },
	}
	local R = { posZ = 0, pitchKick = 0, rollKick = 0, yawKick = 0, vZ = 0, vPitch = 0, vRoll = 0, vYaw = 0, stiff = 30, damp = 0.5, punch = 0 }
	G.cam.rec = R
	local function reachOf(z) local s = sqrt(math.max(1e-4, 1 - z * z)); return exp((-z / s) * math.atan2(s, z)) end
	local function recoil(id, ads)
		local c = REC[id]
		if not c then return end
		local k = (ads and 0.55 or 1) * c.stiff / reachOf(c.damp)
		local side = math.random() < 0.5 and -1 or 1
		R.stiff = c.stiff; R.damp = c.damp
		R.vZ += c.back * k; R.vPitch += c.flip * k * (0.85 + math.random() * 0.3); R.vRoll += c.roll * k * side * (0.5 + math.random() * 0.5); R.vYaw += c.yaw * k * (math.random() * 2 - 1)
		if c.punch then R.punch = math.max(R.punch, c.punch * (ads and 0.55 or 1)) end
	end
	local SPRUNG = { { "posZ", "vZ" }, { "pitchKick", "vPitch" }, { "rollKick", "vRoll" }, { "yawKick", "vYaw" } }
	local function recoilStep(dt) -- (worked out exactly, not in small steps: the kick is the same whatever the frame rate)
		local w = R.stiff
		local a, wd = R.damp * w, w * sqrt(math.max(1e-4, 1 - R.damp * R.damp))
		local e, c, sn = exp(-a * dt), cos(wd * dt), sin(wd * dt)
		for _, q in SPRUNG do
			local x0, v0 = R[q[1]], R[q[2]]
			R[q[1]] = e * (x0 * c + ((v0 + a * x0) / wd) * sn); R[q[2]] = e * (v0 * c - ((a * v0 + w * w * x0) / wd) * sn)
		end
		R.punch *= exp(-dt * 11)
		if abs(R.posZ) + abs(R.pitchKick) + abs(R.rollKick) + abs(R.yawKick) < 1e-5 and abs(R.vZ) + abs(R.vPitch) + abs(R.vRoll) + abs(R.vYaw) < 1e-4 then
			R.posZ = 0; R.pitchKick = 0; R.rollKick = 0; R.yawKick = 0; R.vZ = 0; R.vPitch = 0; R.vRoll = 0; R.vYaw = 0
			if R.punch < 1e-4 then R.punch = 0 end
		end
	end

	function C.look(dx, dy)
		if dx == 0 and dy == 0 then return end
		local k = C.sens * (1 - C.zoom * 0.4)
		C.yaw += dx * k
		C.pitch = clamp(C.pitch - dy * k, -1.3, 1.3)
		C.idle = 0
	end
	function C.turn(by) C.yaw += by; C.idle = 0 end
	-- U changes the view. On foot: through her eyes, or from behind her. At the wheel there are three, and the car remembers its
	-- own choice: the driver's seat, a camera on the bonnet, and from behind the car (until one is chosen it follows the view on foot).
	local CAR_VIEWS = { [0] = "Driver's seat", "Bonnet camera", "Behind the car" }
	local function carView() if C.car == nil then return C.first and 0 or 2 end return C.car end
	function C.toggle()
		if G.player.car then C.car = (carView() + 1) % 3; G.msg(CAR_VIEWS[C.car], 1.5)
		else C.first = not C.first; G.msg(C.first and "First person" or "Third person", 1.5) end
	end
	G.kick = function(a) -- recoil: the view jumps, and comes back
		a = a or 0
		C.kick = math.min(0.14, C.kick + a); C.yaw += (math.random() - 0.5) * a * 0.7
	end
	-- A cut tips the view over the way the blade is going (on a spring, so it comes back and settles); the heavy one straight
	-- down dips it instead. dir: 1 = the blade travels to her left, -1 = to her right, 0 = straight down.
	G.swingRoll = function(dir, heavy) C.rollV += (dir or 0) * 1.15; C.kick -= heavy and 0.035 or 0.008 end
	G.camSnap = function() local p = G.player; C.yaw = p.ang; C.pitch = -0.12; C.dist = 46; C.roll = 0; C.rollV = 0 end
	G.aimPoint = function(maxd)
		local sh = G.cam.shot
		local p = G.player
		if not sh then return { x = p.x + cos(p.ang) * (maxd or 280), y = p.y + sin(p.ang) * (maxd or 280) } end
		local slope = tan(clamp(C.pitch, -1.3, 1.3))
		local d = G.rayDistS(sh.o[1], sh.o[3], sh.o[2], C.yaw, slope, maxd or 280)
		return { x = sh.o[1] + cos(C.yaw) * d, y = sh.o[3] + sin(C.yaw) * d, h = math.max(0, sh.o[2] + slope * d) }
	end

	local lastShot, veh, vehAng = -9, nil, 0
	function C.update(dt)
		local p = G.player
		cam.CameraType = Enum.CameraType.Scriptable
		C.kick *= exp(-dt * 7)
		C.idle += dt
		if p.shotAt ~= lastShot then -- a shot of hers: the gun kicks
			if p.shotAt > lastShot and G.time - p.shotAt < 0.25 and not p.car then recoil(p.shotId, G.aiming) end
			lastShot = p.shotAt
		end
		if dt > 0 then recoilStep(dt) end
		do -- (the roll of the view: a spring, a little under-damped, so it swings back through level once and stops)
			local w, n = 16, math.max(1, math.ceil(dt * 240))
			local h, r, v = dt / n, C.roll, C.rollV
			for _ = 1, n do v += (-w * w * r - 1.2 * w * v) * h; r += v * h end
			if abs(r) + abs(v) * 0.05 < 1e-5 then r = 0; v = 0 end
			C.roll = r; C.rollV = v
		end
		local car = p.car
		local view = car and carView() or 2
		local inside = car ~= nil and view < 2 and not p.dead and G.carSeat ~= nil
		C.zoom += (((G.aiming and not car and not p.dead) and 1 or 0) - C.zoom) * math.min(1, dt * 10)
		if inside then -- at the wheel the view turns with the car, and settles forward again when the mouse is left alone
			if veh == car then C.yaw += G.angDiff(car.ang, vehAng) else C.yaw = car.ang; C.pitch = -0.05 end
			veh = car; vehAng = car.ang
			if abs(car.speed) > 4 and C.idle > 1.3 then C.yaw += G.angDiff(car.ang, C.yaw) * math.min(1, dt * 5); C.pitch += (-0.05 - C.pitch) * math.min(1, dt * 3) end
		else
			if veh then C.pitch = -0.12 end
			veh = nil
			if car and C.idle > 1.2 and abs(car.speed) > 30 then -- at the wheel the view swings round behind the car
				local want = car.speed < 0 and car.ang + math.pi or car.ang
				C.yaw += G.angDiff(want, C.yaw) * math.min(1, dt * 2.5)
				C.pitch += (-0.2 - C.pitch) * math.min(1, dt * 2)
			end
		end
		local yaw, pitch = C.yaw, clamp(C.pitch + C.kick, -1.35, 1.35)
		if inside and view == 1 then pitch = math.max(pitch, -0.5) end -- (the bonnet camera cannot tip far enough down to look into the bonnet it stands on)
		local cp, sp = cos(pitch), sin(pitch)
		local fx, fh, fy = cos(yaw) * cp, sp, sin(yaw) * cp
		local rx, ry = -sin(yaw), cos(yaw)
		local crouched = p.sneak and not p.air
		local eye = p.z + (crouched and 15 + 9 * (p.peek or 0) or 25) * HS
		local ox, oh, oy -- where the camera is
		local first = C.first and not car and not p.dead
		if inside then
			local a, h, d = G.carSeat(car, view == 0)
			local cs, sn = cos(car.ang), sin(car.ang)
			ox, oh, oy = car.x + cs * a - sn * d, h, car.y + sn * a + cs * d
		elseif first then
			ox, oh, oy = p.x + cos(yaw) * 2, eye, p.y + sin(yaw) * 2
			if p.climb then -- on a wall: held back from it, so she can look along it and up it
				local l = math.max(1e-6, G.hypot(p.climb.dx, p.climb.dy))
				ox, oy = p.x - p.climb.dx / l * 4, p.y - p.climb.dy / l * 4
			end
		else
			local av = G.avatar and G.avatar.active -- (a Roblox avatar is broad: seen from further off and further over, so it never hides the sights)
			local side, want = (car or p.dead) and 0 or (G.aiming and (av and 11 or 7) or (av and 9 or 5)), car and 95 or p.dead and 70 or G.aiming and (av and 38 or 24) or (av and 54 or 46)
			local px, ph, py = p.x + rx * side, (car and 20 or eye + (av and (G.aiming and 2 or 8) or 3)), p.y + ry * side
			if not G.free(px, py, 2) and not car then px, py = p.x, p.y end -- (never put the pivot inside a wall)
			-- back from the pivot until something is in the way
			local ground = G.rayDistS(px, py, ph, yaw + math.pi, -sp / math.max(0.2, cp), want * cp + 4)
			local d = clamp((ground - 4) / math.max(0.2, cp), 3, want)
			C.dist = d < C.dist and d or C.dist + (d - C.dist) * math.min(1, dt * 6)
			ox, oh, oy = px - fx * C.dist, math.max(1.5, ph - fh * C.dist), py - fy * C.dist
		end
		local pos = Vector3.new(ox * S, oh * S, oy * S)
		local roll = (first or inside) and C.roll or C.roll * 0.5
		cam.CFrame = CFrame.lookAt(pos, pos + Vector3.new(fx, fh, fy)) * CFrame.Angles(0, 0, roll)
		local w = G.WEAPONS[p.cur]
		local fov = (G.aiming and not car) and (p.cur == "rifle" and 32 or (w and w.melee) and 62 or 50) or 70
		C.fov += (fov - C.fov) * math.min(1, dt * 10)
		cam.FieldOfView = C.fov + math.deg(R.punch)
		-- the line the crosshair lies on, starting level with her so nothing behind her is hit
		local t0 = math.max(0, (p.x - ox) * fx + (eye - oh) * fh + (p.y - oy) * fy)
		local ux, uh, uy = -cos(yaw) * sp, cp, -sin(yaw) * sp
		local gc = G.cam
		gc.yaw = yaw
		gc.shot = { o = { ox + fx * t0, oh + fh * t0, oy + fy * t0 }, f = { fx, fh, fy }, r = { rx, 0, ry }, u = { ux, uh, uy } }
		-- for whatever is drawn in front of the eye (see Viewmodel): where the eye is, the line of sight, and up and right of it, tipped as the picture is
		local cr, sr = cos(roll), sin(roll)
		gc.eye = { ox, oh, oy }; gc.f = gc.shot.f
		gc.r = { rx * cr + ux * sr, uh * sr, ry * cr + uy * sr }; gc.u = { ux * cr - rx * sr, uh * cr, uy * cr - ry * sr }
		gc.pitch = pitch; gc.rawPitch = C.pitch; gc.rawYaw = C.yaw; gc.zoom = C.zoom; gc.fov = C.fov + math.deg(R.punch); gc.roll = roll
		gc.fp = first; gc.seat = inside and view == 0; gc.inside = inside
		C.isFirst = first
		return first
	end
	return C
end
