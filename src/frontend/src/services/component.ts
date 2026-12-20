import { ComponentService as ComponentBinding } from '../../bindings/github.com/wensboy/ticube/backend/service/component'

/** PickFileInput narrows what the system file chooser offers. */
export type PickFileInput = {
  /** title is the caption the chooser prints, empty for the platform default. */
  title?: string
  /** extensions are the suffixes the chooser accepts, written without the dot: svg, png. */
  extensions: string[]
  /** maxBytes refuses a file larger than this, 0 for no cap. */
  maxBytes?: number
}

/** PickFileResult is the chosen file: where it was, what it is called, and what it holds. */
export type PickFileResult = {
  path: string
  name: string
  mime: string
  /** dataUrl is the file content in the only form an image element can render from a local file. */
  dataUrl: string
}

/**
 * ComponentService is the contract for the native interactions the web view cannot perform itself.
 *
 * A browser file input hands the page a stand in for the path, while a feature that reads or writes a directory needs
 * the path the backend can actually open. The system chooser is the only way to learn it.
 */
export interface ComponentService {
  /**
   * pickDirectory opens the system's directory chooser and answers the path it returned.
   *
   * An empty answer means the chooser was dismissed: the caller keeps whatever it had instead of reporting an error.
   */
  pickDirectory(): Promise<string>
  /**
   * pickFile opens the system's file chooser and answers the chosen file with its content.
   *
   * An empty answer means the chooser was dismissed, which the caller treats the same way a dismissed directory
   * chooser is treated: nothing changes.
   */
  pickFile(input: PickFileInput): Promise<PickFileResult | null>
}

// componentService talks to the backend. The call is not mocked: a real chooser is the whole point of the service.
export const componentService: ComponentService = {
  async pickDirectory() {
    return (await ComponentBinding.PickDirectory()) ?? ''
  },

  async pickFile(input) {
    const result = await ComponentBinding.PickFile({
      title: input.title ?? '',
      extensions: input.extensions,
      maxBytes: input.maxBytes ?? 0,
    })
    // A dismissed chooser comes back as an empty result rather than an error.
    if (!result || !result.path) {
      return null
    }
    return {
      path: result.path,
      name: result.name,
      mime: result.mime,
      dataUrl: result.dataUrl,
    }
  },
}
