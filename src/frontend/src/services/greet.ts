import { GreetService as GreetBinding } from '../../bindings/github.com/wensboy/ticube/backend/service/greet'

/** GreetService is the sample service the shell uses to exercise the log routes. */
export interface GreetService {
  /** greet answers with a greeting and writes one record through every route. */
  greet(name: string): Promise<string>
}

export const greetService: GreetService = {
  async greet(name) {
    return String(await GreetBinding.Greet(name))
  },
}
