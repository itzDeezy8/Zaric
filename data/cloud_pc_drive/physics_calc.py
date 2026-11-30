# Runs directly on Ra Cloud PC Python 3 Runtime
import math

gravity = 9.81
launch_speed = 18.5
angle_deg = 45
t_flight = (2 * launch_speed * math.sin(math.radians(angle_deg))) / gravity
range_m = (launch_speed ** 2) * math.sin(math.radians(2 * angle_deg)) / gravity
print(f"Projectile Flight Time: {t_flight:.2f}s | Horizontal Range: {range_m:.2f}m")