import { ComponentService as ComponentBinding } from '../../bindings/github.com/wensboy/lightpc/backend/service/component'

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
}

// componentService talks to the backend. The call is not mocked: a real chooser is the whole point of the service.
export const componentService: ComponentService = {
  async pickDirectory() {
    return (await ComponentBinding.PickDirectory()) ?? ''
  },
}
