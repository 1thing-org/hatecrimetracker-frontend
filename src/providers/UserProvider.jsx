import axios from "axios";
import React, { Component, createContext } from "react";
import { auth } from "../firebase";
import JwtService from '../utility/auth/jwt/jwtService'
import appConfig from "../configs/appConfig";
export const UserContext = createContext({ user: null });
const jwt = new JwtService({});

class UserProvider extends Component {
    state = {
        user: null
    };

    checkedAdminUid = null;
    unsubscribeIdToken = null;

    componentDidMount() {
        this.unsubscribeIdToken = auth.onIdTokenChanged(async userAuth => {
            if (userAuth) {
                const { uid, email, displayName, photoURL } = userAuth;
                try {
                    const token = await userAuth.getIdToken();
                    jwt.setToken(token);
                    // Only hit /isadmin on first sign-in or user switch; routine
                    // hourly token refreshes just update localStorage silently.
                    if (this.checkedAdminUid === uid && this.state.user) {
                        return;
                    }
                    const user = { email, displayName, photoURL };
                    const response = await axios.get(appConfig.api_endpoint + "/isadmin");
                    if (response.data && response.data.is_admin) {
                        user.isadmin = true;
                    }
                    this.checkedAdminUid = uid;
                    this.setState({ user });
                } catch (e) {
                    console.log("Error checking if current user is admin:" + e);
                    this.setState({ user: { email, displayName, photoURL } });
                }
            } else {
                this.checkedAdminUid = null;
                localStorage.removeItem(jwt.jwtConfig.storageTokenKeyName);
                this.setState({ user: null });
            }
        });
    }

    componentWillUnmount() {
        if (this.unsubscribeIdToken) {
            this.unsubscribeIdToken();
        }
    }
    // constructor(props, context) {
    //     super(props, context);
    //     componentDidMount = async () => {
    //         alert("componentDidMount")
    //         auth.onAuthStateChanged(async userAuth => {
    //             //   const user = await generateUserDocument(userAuth);
    //             alert("onAuthStateChanged")
    //             user = null
    //             if (userAuth) {
    //                 const { email, displayName, photoURL } = userAuth;
    //                 user = { email, displayName, photoURL };
    //             }
    //             this.setState({ user });
    //         });
    //     };
    // }

    render() {
        const { user } = this.state;

        return (
            <UserContext.Provider value={user}>
                {this.props.children}
            </UserContext.Provider>
        );
    }

}

export default UserProvider;