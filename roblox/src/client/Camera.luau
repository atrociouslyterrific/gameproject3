--!nolint
-- Camera: a scripted camera over Tsubaki's shoulder (or through her eyes: U), turned with the mouse. It also tells the
-- simulation where the crosshair points — G.cam.shot is the line every shot of hers follows — and answers G.aimPoint,
-- G.kick and G.camSnap.
local Draw = require(script.Parent.Draw)
local S = Draw.S

return function(G)
	local cam = workspace.CurrentCamera
	local HS = G.HS
	local cos, sin, tan, clamp = math.cos, math.sin, math.tan, math.clamp
	local C = { yaw = math.pi / 2, pitch = -0.12, first = false, dist = 46, kick = 0, idle = 0, fov = 70, sens = 0.0042 }
	G.cam = { yaw = C.yaw }

	function C.look(dx, dy)
		if dx == 0 and dy == 0 then return end
		local k = C.sens * (G.aiming and 0.6 or 1)
		C.yaw += dx * k
		C.pitch = clamp(C.pitch - dy * k, -1.3, 1.3)
		C.idle = 0
	end
	function C.turn(by) C.yaw += by; C.idle = 0 end
	G.kick = function(a) C.kick += a or 0; C.pitch = clamp(C.pitch + (a or 0) * 0.35, -1.3, 1.3) end
	G.camSnap = function() local p = G.player; C.yaw = p.ang; C.pitch = -0.12; C.dist = 46 end
	G.aimPoint = function(maxd)
		local sh = G.cam.shot
		local p = G.player
		if not sh then return { x = p.x + cos(p.ang) * (maxd or 280), y = p.y + sin(p.ang) * (maxd or 280) } end
		local slope = tan(clamp(C.pitch, -1.3, 1.3))
		local d = G.rayDistS(sh.o[1], sh.o[3], sh.o[2], C.yaw, slope, maxd or 280)
		return { x = sh.o[1] + cos(C.yaw) * d, y = sh.o[3] + sin(C.yaw) * d, h = math.max(0, sh.o[2] + slope * d) }
	end

	function C.update(dt)
		local p = G.player
		cam.CameraType = Enum.CameraType.Scriptable
		C.kick *= math.exp(-dt * 12)
		C.idle += dt
		local car = p.car
		if car and C.idle > 1.2 and math.abs(car.speed) > 30 then -- at the wheel the view swings round behind the car
			local want = car.speed < 0 and car.ang + math.pi or car.ang
			C.yaw += G.angDiff(want, C.yaw) * math.min(1, dt * 2.5)
			C.pitch += (-0.2 - C.pitch) * math.min(1, dt * 2)
		end
		local yaw, pitch = C.yaw, clamp(C.pitch + C.kick, -1.35, 1.35)
		local cp, sp = cos(pitch), sin(pitch)
		local fx, fh, fy = cos(yaw) * cp, sp, sin(yaw) * cp
		local rx, ry = -sin(yaw), cos(yaw)
		local crouched = p.sneak and not p.air
		local eye = p.z + (crouched and 15 + 9 * (p.peek or 0) or 25) * HS
		local ox, oh, oy -- where the camera is
		local first = C.first and not car and not p.dead
		if first then
			ox, oh, oy = p.x + cos(yaw) * 2, eye, p.y + sin(yaw) * 2
		else
			local side, want = (car or p.dead) and 0 or (G.aiming and 7 or 5), car and 95 or p.dead and 70 or G.aiming and 24 or 46
			local px, ph, py = p.x + rx * side, (car and 20 or eye + 3), p.y + ry * side
			if not G.free(px, py, 2) and not car then px, py = p.x, p.y end -- (never put the pivot inside a wall)
			-- back from the pivot until something is in the way
			local ground = G.rayDistS(px, py, ph, yaw + math.pi, -sp / math.max(0.2, cp), want * cp + 4)
			local d = clamp((ground - 4) / math.max(0.2, cp), 3, want)
			C.dist = d < C.dist and d or C.dist + (d - C.dist) * math.min(1, dt * 6)
			ox, oh, oy = px - fx * C.dist, math.max(1.5, ph - fh * C.dist), py - fy * C.dist
		end
		local pos = Vector3.new(ox * S, oh * S, oy * S)
		cam.CFrame = CFrame.lookAt(pos, pos + Vector3.new(fx, fh, fy))
		local w = G.WEAPONS[p.cur]
		local fov = (G.aiming and not car) and (p.cur == "rifle" and 32 or (w and w.melee) and 62 or 50) or 70
		C.fov += (fov - C.fov) * math.min(1, dt * 10)
		cam.FieldOfView = C.fov
		-- the line the crosshair lies on, starting level with her so nothing behind her is hit
		local t0 = math.max(0, (p.x - ox) * fx + (eye - oh) * fh + (p.y - oy) * fy)
		G.cam.yaw = yaw
		G.cam.shot = { o = { ox + fx * t0, oh + fh * t0, oy + fy * t0 }, f = { fx, fh, fy }, r = { rx, 0, ry }, u = { -cos(yaw) * sp, cp, -sin(yaw) * sp } }
		C.isFirst = first
		return first
	end
	return C
end
