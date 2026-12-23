import { useEffect, useRef, useState } from 'react'
import { leafGame } from '../../config/leafGame'

interface Leaf {
  x: number
  y: number
  vx: number
  vy: number
  rotation: number
  rotationSpeed: number
  size: number
  color: string
  phase: number
}

const { leaves, basket } = leafGame

/** Something to do with the mouse while a profile is written. It fills its parent and never takes the keyboard. */
export function LeafCatcherGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef({
    leaves: [] as Leaf[],
    // Rim (top opening) — follows cursor directly
    rimX: 0,
    rimY: 0,
    // Bottom of basket — trails with momentum
    bottomX: 0,
    bottomY: 0,
    bottomVx: 0,
    bottomVy: 0,
    // Target from cursor
    targetX: 0,
    targetY: 0,
    score: 0,
    frame: 0,
  })
  const [score, setScore] = useState(0)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const resize = () => {
      const parent = canvas.parentElement
      if (!parent) return
      canvas.width = parent.clientWidth
      canvas.height = parent.clientHeight
      const cx = canvas.width / 2
      const cy = canvas.height / 2
      const s = stateRef.current
      s.rimX = cx; s.rimY = cy
      s.bottomX = cx; s.bottomY = cy + basket.height_px
      s.targetX = cx; s.targetY = cy
    }
    resize()
    // The room changes with the window, and also when a notice comes or goes above.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    if (canvas.parentElement) observer?.observe(canvas.parentElement)

    const handleMove = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect()
      stateRef.current.targetX = clientX - rect.left
      stateRef.current.targetY = clientY - rect.top
    }
    const onMouse = (e: MouseEvent) => handleMove(e.clientX, e.clientY)
    const onTouch = (e: TouchEvent) => {
      if (e.touches[0]) handleMove(e.touches[0].clientX, e.touches[0].clientY)
    }
    canvas.addEventListener('mousemove', onMouse)
    canvas.addEventListener('touchmove', onTouch, { passive: true })

    const ctx = canvas.getContext('2d')!
    let raf: number

    const spawnLeaf = () => {
      const s = stateRef.current
      s.leaves.push({
        x: Math.random() * canvas.width,
        y: -20,
        vx: (Math.random() - 0.5) * leaves.drift,
        vy: leaves.slowest_start + Math.random() * (leaves.fastest_start - leaves.slowest_start),
        rotation: Math.random() * Math.PI * 2,
        rotationSpeed: (Math.random() - 0.5) * leaves.spin,
        size: leaves.smallest_px + Math.random() * (leaves.largest_px - leaves.smallest_px),
        color: leaves.colours[Math.floor(Math.random() * leaves.colours.length)],
        phase: Math.random() * Math.PI * 2,
      })
    }

    const drawLeaf = (leaf: Leaf) => {
      ctx.save()
      ctx.translate(leaf.x, leaf.y)
      ctx.rotate(leaf.rotation)
      ctx.fillStyle = leaf.color
      ctx.globalAlpha = 0.85
      ctx.beginPath()
      const sz = leaf.size
      ctx.moveTo(0, -sz)
      ctx.bezierCurveTo(sz * 0.6, -sz * 0.6, sz * 0.8, sz * 0.2, 0, sz)
      ctx.bezierCurveTo(-sz * 0.8, sz * 0.2, -sz * 0.6, -sz * 0.6, 0, -sz)
      ctx.fill()
      ctx.strokeStyle = leaf.color
      ctx.globalAlpha = 0.5
      ctx.lineWidth = 0.8
      ctx.beginPath()
      ctx.moveTo(0, -sz * 0.6)
      ctx.lineTo(0, sz * 0.8)
      ctx.stroke()
      ctx.restore()
    }

    const drawBasket = () => {
      const s = stateRef.current
      const rx = s.rimX
      const ry = s.rimY
      const bx = s.bottomX
      const by = s.bottomY

      ctx.globalAlpha = 0.7

      // Left side
      ctx.strokeStyle = '#8B7355'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(rx - basket.rim_width_px / 2, ry)
      ctx.quadraticCurveTo(
        (rx - basket.rim_width_px / 2 + bx - basket.bottom_width_px / 2) / 2 - 4, (ry + by) / 2,
        bx - basket.bottom_width_px / 2, by,
      )
      ctx.stroke()

      // Right side
      ctx.beginPath()
      ctx.moveTo(rx + basket.rim_width_px / 2, ry)
      ctx.quadraticCurveTo(
        (rx + basket.rim_width_px / 2 + bx + basket.bottom_width_px / 2) / 2 + 4, (ry + by) / 2,
        bx + basket.bottom_width_px / 2, by,
      )
      ctx.stroke()

      // Bottom arc
      ctx.beginPath()
      ctx.ellipse(bx, by, basket.bottom_width_px / 2, 4, 0, 0, Math.PI)
      ctx.stroke()

      // Rim (top opening) — thicker
      ctx.strokeStyle = '#6B5335'
      ctx.lineWidth = 3
      ctx.globalAlpha = 0.85
      ctx.beginPath()
      ctx.ellipse(rx, ry, basket.rim_width_px / 2, 6, 0, 0, Math.PI * 2)
      ctx.stroke()

      // Horizontal weave lines
      ctx.strokeStyle = '#A08060'
      ctx.lineWidth = 0.8
      ctx.globalAlpha = 0.3
      const rows = 5
      for (let i = 1; i <= rows; i++) {
        const t = i / (rows + 1)
        const wy = ry + (by - ry) * t
        const wHalfW = (basket.rim_width_px / 2) * (1 - t) + (basket.bottom_width_px / 2) * t
        const wcx = rx * (1 - t) + bx * t
        ctx.beginPath()
        ctx.ellipse(wcx, wy, wHalfW, 3 * (1 - t * 0.5), 0, 0, Math.PI * 2)
        ctx.stroke()
      }

      // Diagonal crisscross lines
      ctx.lineWidth = 0.7
      ctx.globalAlpha = 0.25
      const strands = 7
      for (let i = 0; i < strands; i++) {
        const rimT = i / (strands - 1) // 0..1 across rim
        const rimPx = rx - basket.rim_width_px / 2 + basket.rim_width_px * rimT
        // Cross to opposite side at bottom
        const crossT = 1 - rimT
        const botPx = bx - basket.bottom_width_px / 2 + basket.bottom_width_px * crossT
        const midX = (rimPx + botPx) / 2 + (bx - rx) * 0.5
        const midY = (ry + by) / 2
        ctx.beginPath()
        ctx.moveTo(rimPx, ry + 6)
        ctx.quadraticCurveTo(midX, midY, botPx, by - 3)
        ctx.stroke()
      }

      ctx.globalAlpha = 1
    }

    const tick = () => {
      const s = stateRef.current
      s.frame++

      // Spawn leaves
      if (s.frame % leaves.frames_between === 0) spawnLeaf()

      // Rim follows cursor directly
      s.rimX = s.targetX
      s.rimY = s.targetY

      // Bottom trails with spring/momentum physics
      const dx = s.rimX - s.bottomX
      const dy = (s.rimY + basket.height_px) - s.bottomY
      s.bottomVx += dx * basket.spring
      s.bottomVy += dy * basket.spring
      s.bottomVx *= basket.damping
      s.bottomVy *= basket.damping
      s.bottomX += s.bottomVx
      s.bottomY += s.bottomVy

      // Update leaves
      s.leaves = s.leaves.filter((leaf) => {
        leaf.vy += leaves.gravity
        leaf.vx += Math.sin(s.frame * 0.015 + leaf.phase) * leaves.wind_strength * 0.008
        leaf.x += leaf.vx
        leaf.y += leaf.vy
        leaf.rotation += leaf.rotationSpeed

        // Check catch — leaf enters the rim opening
        const distToRim = Math.sqrt((leaf.x - s.rimX) ** 2 + (leaf.y - s.rimY) ** 2)
        if (distToRim < basket.rim_width_px / 2 && leaf.y >= s.rimY - 4 && leaf.y <= s.rimY + 12) {
          s.score++
          setScore(s.score)
          return false
        }

        return leaf.y < canvas.height + 30
      })

      // Draw
      ctx.clearRect(0, 0, canvas.width, canvas.height)


      s.leaves.forEach(drawLeaf)
      drawBasket()

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(raf)
      observer?.disconnect()
      canvas.removeEventListener('mousemove', onMouse)
      canvas.removeEventListener('touchmove', onTouch)
    }
  }, [])

  return (
    <div className="flex-1 flex flex-col items-center justify-center" style={{ position: 'relative', width: '100%', height: '100%' }}>
      <canvas
        ref={canvasRef}
        aria-hidden
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', cursor: 'none' }}
      />
      <div style={{ position: 'absolute', bottom: 16, left: '50%', transform: 'translateX(-50%)', fontFamily: 'var(--font-ui)', fontSize: 'var(--text-meta)', color: 'var(--sage-text)' }}>
        {score > 0 ? `${score} leaves caught` : 'Move to catch falling leaves'}
      </div>
    </div>
  )
}
