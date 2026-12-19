import { app } from 'electron'
import { join } from 'path'

export function resourcePath(file: string): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'assets', file)
    : join(app.getAppPath(), 'resources', file)
}
