import { AppType } from "../../types"
import auth from "./auth"
import autoUpdate from "./auto-update"
import manifest from "./manifest"
import service from "./service"

export default (app: AppType) => {
  auth(app)
  autoUpdate(app)
  manifest(app)
  service(app)
}
