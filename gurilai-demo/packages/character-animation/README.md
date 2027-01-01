# @gurilai/character-animation

28-bone 2D skeletal rig, 2-bone analytical Inverse Kinematics, biological procedural idle, and validated motion execution engine.

## Architecture
- `GorillaRig`: Hierarchical skeleton (`root` to `head`, arms, legs, and face bones) with joint limits and attachment sockets.
- `IKController`: Law-of-cosines 2-bone IK solver for arms and legs.
- `ProceduralMotion`: Local 60fps evaluators for breathing, dancing, balancing on head, eating, sitting, jumping, spinning, waving, and steering.
- `MotionPlanner`: Validates incoming AI or programmatic `MotionPlan` payloads via Zod.
- `AnimationController`: Blends idle, sequential, parallel, and IK layers cleanly.
