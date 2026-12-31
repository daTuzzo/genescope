import type { NextRequest } from 'next/server'
import { existsSync } from 'fs'
import { readFile } from 'fs/promises'
import path from 'path'
import { isValidProfileName, reportFolder } from '../../../../lib/safe-names.ts'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await params
    const decoded = decodeURIComponent(filename)

    // filename format: "profileName/report-file.md"
    // Sanitize to prevent directory traversal
    const parts = decoded.split('/')
    if (parts.length !== 2 || !isValidProfileName(parts[0]) || !parts[1].endsWith('.md')) {
      return Response.json({ error: 'Invalid report path' }, { status: 400 })
    }

    const [profileName, safeFile] = parts
    if (path.win32.basename(safeFile) !== safeFile) {
      return Response.json({ error: 'Invalid report path' }, { status: 400 })
    }

    // The list uses the registered version. Different versions can share a filename.
    const registryPath = path.join(process.cwd(), 'profiles', 'registry.json')
    let folder = 'reports'
    if (existsSync(registryPath)) {
      const { profiles } = JSON.parse(await readFile(registryPath, 'utf8'))
      const profile = profiles.find((entry: { name: string }) => entry.name === profileName)
      if (profile) {
        const registered = reportFolder(profileName, profile.reportsDir)
        if (!registered) return Response.json({ error: 'Report not found' }, { status: 404 })
        folder = registered
      }
    }
    const filePath = path.join(process.cwd(), 'profiles', profileName, folder, safeFile)
    const content = await readFile(filePath, 'utf-8')

    return Response.json({
      filename: `${profileName}/${safeFile}`,
      profileName,
      content,
    })
  } catch (error) {
    console.error('Error reading report:', error)
    return Response.json({ error: 'Report not found' }, { status: 404 })
  }
}
