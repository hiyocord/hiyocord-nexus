import { AppType } from "../../types"
import auth from "./auth"
import manifest from "./manifest"

export default (app: AppType) => {
  auth(app)
  manifest(app)
}
