'use client'

import Image from 'next/image'
import { useEffect, useRef } from 'react'

export function Mascot() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const node = canvas.current!
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let disposed = false
    let stop: (() => void) | undefined

    async function setup() {
      stop?.()
      node.hidden = true
      if (motion.matches) return
      // The poster is already on screen, so let the page finish hydrating first.
      await new Promise<void>((resolve) => {
        if ('requestIdleCallback' in window) requestIdleCallback(() => resolve(), { timeout: 1500 })
        else setTimeout(resolve, 200)
      })
      if (disposed || motion.matches) return
      const { fragment } = await import('./mascot-shader')
      if (disposed || motion.matches) return
      node.width = node.height = Math.min(384, Math.round(node.parentElement!.clientWidth * Math.min(devicePixelRatio, 2)))
      const gl = node.getContext('webgl2', {
        failIfMajorPerformanceCaveat: true,
        alpha: true,
        antialias: false,
        powerPreference: 'low-power',
      })
      if (!gl) return
      const program = gl.createProgram()!
      function attach(kind: number, code: string) {
        const shader = gl!.createShader(kind)!
        gl!.shaderSource(shader, code)
        gl!.compileShader(shader)
        gl!.attachShader(program, shader)
        gl!.deleteShader(shader)
      }
      attach(gl.VERTEX_SHADER, `#version 300 es
        void main() {
          vec2 xy = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
          gl_Position = vec4(xy,0.,1.);
        }`)
      attach(gl.FRAGMENT_SHADER, fragment)
      gl.linkProgram(program)
      // Asking for the link status blocks the page, so wait for the driver to say it is done.
      const parallel = gl.getExtension('KHR_parallel_shader_compile')
      while (parallel && !disposed && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR) && !gl.isContextLost()) {
        await new Promise(requestAnimationFrame)
      }
      if (disposed) return
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram(program)
        return
      }
      gl.useProgram(program)
      gl.viewport(0, 0, node.width, node.height)
      gl.uniform1f(gl.getUniformLocation(program, 'size'), node.width)
      const turn = gl.getUniformLocation(program, 'turn')
      const blink = gl.getUniformLocation(program, 'blink')
      let x = 0, y = 0, yaw = 0, pitch = 0, last = 0, frame = 0
      const look = (event: PointerEvent) => {
        const rect = node.getBoundingClientRect()
        x = Math.tanh((event.clientX - rect.left - rect.width / 2) / 360) * .28
        y = Math.tanh((event.clientY - rect.top - rect.height / 2) / 350) * .14
      }
      const reset = () => { x = y = 0 }
      const draw = (time: number) => {
        if (gl.isContextLost()) { node.hidden = true; return }
        frame = requestAnimationFrame(draw)
        if (time - last < 32) return
        const ease = 1 - Math.exp((last - time) / 155)
        last = time
        yaw += (x - yaw) * ease
        pitch += (y - pitch) * ease
        gl.uniform2f(turn, yaw + .053 * Math.sin(time / 1330), pitch + .032 * Math.cos(time / 970))
        gl.uniform1f(blink, Math.max(0, 1 - Math.abs(time % 5900 - 3960) / 105))
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        node.hidden = false
      }
      const observe = new IntersectionObserver(([entry]) => {
        cancelAnimationFrame(frame)
        window.removeEventListener('pointermove', look)
        if (entry.isIntersecting) {
          window.addEventListener('pointermove', look, { passive: true })
          frame = requestAnimationFrame(draw)
        }
      })
      observe.observe(node.parentElement!)
      document.addEventListener('pointerleave', reset)
      stop = () => {
        observe.disconnect()
        document.removeEventListener('pointerleave', reset)
        window.removeEventListener('pointermove', look)
        cancelAnimationFrame(frame)
        gl.deleteProgram(program)
      }
    }
    const start = () => { void setup().catch(() => { node.hidden = true }) }
    motion.addEventListener('change', start)
    start()
    return () => {
      disposed = true
      motion.removeEventListener('change', start)
      stop?.()
    }
  }, [])

  return (
    <div className="mascot relative size-36 sm:size-48" aria-hidden="true">
      <div className="mascot-head size-full">
        <Image priority src="/caedora-logo.png" alt="" width={192} height={192} className="size-full" />
        <canvas hidden ref={canvas} className="absolute inset-0 size-full" />
      </div>
    </div>
  )
}
